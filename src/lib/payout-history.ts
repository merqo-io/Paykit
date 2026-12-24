import { PAYOUT_CHANGE_COLUMNS } from "@/lib/columns";
import type { createServerClient } from "@/lib/supabase/server";
import type { PaymentConfigKind, PayoutChange } from "@/lib/types";

type SessionClient = Awaited<ReturnType<typeof createServerClient>>;

export type PayoutChangeEntry = Omit<PayoutChange, "id" | "vendor_id">;

/** `ok: false` means unknown, which is not the same as no changes. */
export type PayoutRead<T> = { ok: true; value: T } | { ok: false };

const HISTORY_LIMIT = 5;
const NOTICE_DAYS = 7;

export async function readPayoutHistory(
  supabase: SessionClient,
  vendorId: string,
): Promise<PayoutRead<PayoutChangeEntry[]>> {
  const { data, error } = await supabase
    .from("payout_change_history")
    .select(PAYOUT_CHANGE_COLUMNS)
    .eq("vendor_id", vendorId)
    .order("changed_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) {
    console.error("readPayoutHistory failed", error.message);
    return { ok: false };
  }
  return { ok: true, value: data };
}

/** The newest change (not the first set-up) still inside the notice window. */
export async function readRecentPayoutChange(
  supabase: SessionClient,
  vendorId: string,
  now = new Date(),
): Promise<PayoutRead<PayoutChangeEntry | null>> {
  const since = new Date(now.getTime() - NOTICE_DAYS * 24 * 60 * 60 * 1000);
  const { data, error } = await supabase
    .from("payout_change_history")
    .select(PAYOUT_CHANGE_COLUMNS)
    .eq("vendor_id", vendorId)
    .not("old_kind", "is", null)
    .gte("changed_at", since.toISOString())
    .order("changed_at", { ascending: false })
    .limit(1);
  if (error) {
    console.error("readRecentPayoutChange failed", error.message);
    return { ok: false };
  }
  return { ok: true, value: data[0] ?? null };
}

/** `hint` is the last 4 of a PayNow ID, a link's host, or null for a QR image. */
export function payoutMethodText(
  kind: PaymentConfigKind,
  hint: string | null,
): string {
  if (kind === "paynow") return `PayNow ending ${hint}`;
  return hint ? `a payment link (${hint})` : "a QR image";
}

/** Plain text for the vendor alert: no link host, so nothing turns into a link. */
export function payoutChangedAlertText(row: {
  kind: PaymentConfigKind;
  uen: string | null;
  mobile: string | null;
  url: string | null;
}): string {
  let method: string;
  if (row.kind === "paynow") {
    const id = row.uen ?? row.mobile ?? "";
    method = `PayNow ending ${id.slice(-4)}`;
  } else {
    method = row.url ? "a payment link" : "a QR image";
  }
  return `Your PayKit payment details were changed to ${method}. If this wasn't you, sign in to PayKit and check them.`;
}
