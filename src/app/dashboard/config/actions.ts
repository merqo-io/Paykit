"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getVendorSession } from "@/lib/vendor-session";
import { vendorPaymentConfigInputSchema } from "@/lib/schemas";
import type { VendorPaymentConfig } from "@/lib/types";
import {
  paymentConfigRow,
  type PaymentConfigRow,
} from "@/lib/payment-config-row";
import { hasRecentSignIn } from "@/lib/recent-sign-in";
import { payoutChangedAlertText } from "@/lib/payout-history";
import { sendVendorAlert } from "@/lib/vendor-alert";
import { removeReplacedQrImage } from "@/lib/qr-image-cleanup";
import { CONFIG_COLUMNS } from "@/lib/columns";

/** A failed read is reported apart from "no row", which invites a fresh setup that would overwrite saved details. */
export type ConfigRead =
  { ok: true; config: VendorPaymentConfig | null } | { ok: false };

export async function getConfig(): Promise<ConfigRead> {
  const { supabase, user } = await getVendorSession();
  const { data, error } = await supabase
    .from("vendor_payment_config")
    .select(CONFIG_COLUMNS)
    .eq("vendor_id", user.id)
    .maybeSingle();
  if (error) {
    console.error("getConfig failed", error.message);
    return { ok: false };
  }
  return { ok: true, config: data };
}

function configInputFromForm(formData: FormData) {
  if (formData.get("kind") === "pointer") {
    return {
      kind: "pointer",
      label: formData.get("label") ?? "",
      url: formData.get("url") || undefined,
      qr_image_url: formData.get("qr_image_url") || undefined,
    };
  }
  return {
    kind: "paynow",
    payee_name: formData.get("payee_name") ?? "",
    uen: formData.get("uen") ?? "",
    mobile: formData.get("mobile") ?? "",
  };
}

export type SaveConfigState = {
  status: "idle" | "ok" | "error";
  message?: string;
  /** The change was refused until the vendor signs in again. */
  signInAgain?: boolean;
};

const SIGN_IN_AGAIN: SaveConfigState = { status: "error", signInAgain: true };

// What paykit.guard_payout_change() raises.
const STALE_SIGN_IN_CODE = "PKR01";

const PAYOUT_FIELDS = [
  "kind",
  "payee_name",
  "uen",
  "mobile",
  "label",
  "url",
  "qr_image_url",
] as const;

function changesPayout(
  before: VendorPaymentConfig,
  next: PaymentConfigRow,
): boolean {
  return PAYOUT_FIELDS.some((field) => before[field] !== next[field]);
}

export async function saveConfigAction(
  _prev: SaveConfigState,
  formData: FormData,
): Promise<SaveConfigState> {
  const { supabase, user } = await getVendorSession();
  const parsed = vendorPaymentConfigInputSchema.safeParse(
    configInputFromForm(formData),
  );
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ??
        "Check the highlighted fields and try again",
    };
  }

  const row = paymentConfigRow(user.id, parsed.data);

  // Not `.upsert()`: PostgREST's ON CONFLICT DO UPDATE path checks for
  // table-level UPDATE privilege regardless of column-level grants, but this
  // table's UPDATE grant is column-scoped (see 0001_paykit_core.sql). A plain
  // update-or-insert respects column grants like every other write in this
  // app, so the existing grant is enough.
  const { vendor_id, ...writableFields } = row;
  const { data: existing } = await supabase
    .from("vendor_payment_config")
    .select(CONFIG_COLUMNS)
    .eq("vendor_id", vendor_id)
    .maybeSingle();
  const changed = existing !== null && changesPayout(existing, row);
  if (changed && !(await hasRecentSignIn(supabase))) return SIGN_IN_AGAIN;

  const { error } = existing
    ? await supabase
        .from("vendor_payment_config")
        .update(writableFields)
        .eq("vendor_id", vendor_id)
    : await supabase.from("vendor_payment_config").insert(row);
  if (error) {
    if (error.code === STALE_SIGN_IN_CODE) return SIGN_IN_AGAIN;
    console.error("saveConfigAction failed", error.message);
    return { status: "error", message: "Could not save. Try again." };
  }
  await removeReplacedQrImage(
    supabase,
    vendor_id,
    existing?.qr_image_url,
    row.qr_image_url,
  );
  if (changed) {
    after(() => sendVendorAlert(vendor_id, payoutChangedAlertText(row)));
  }
  revalidatePath("/dashboard/config");
  revalidatePath("/dashboard");
  return { status: "ok" };
}
