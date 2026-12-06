import { revalidatePath } from "next/cache";
import type {
  createServerClient,
  createServiceClient,
} from "@/lib/supabase/server";
import { TRANSACTION_COLUMNS } from "@/lib/columns";
import { recordPaymentAudit } from "@/lib/payment-audit";
import { schedulePaymentStatusCallback } from "@/lib/payment-status-callback";
import type { Transaction, TxStatus } from "@/lib/types";

type VendorClient = Awaited<ReturnType<typeof createServerClient>>;
type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

export type VendorDecision = "confirm" | "decline";

export type VendorTransitionResult =
  | { status: "ok"; row: Transaction }
  | { status: "not_found" | "unavailable" | "not_allowed" };

const RULES = {
  confirm: {
    from: ["pending", "claimed"] as TxStatus[],
    patch: () => ({
      status: "confirmed" as const,
      confirmed_at: new Date().toISOString(),
    }),
    audit: "confirmed" as const,
  },
  decline: {
    from: ["claimed"] as TxStatus[],
    patch: () => ({ status: "pending" as const, claimed_at: null }),
    audit: "unclaimed" as const,
  },
};

/**
 * Confirms or declines one of the vendor's own transactions from the
 * dashboard, with the same status moves, audit rows and kit callback as the
 * kit API routes. Ownership is read through the vendor's RLS-scoped client
 * first because the guarded update runs as the service role.
 */
export async function applyVendorDecision(
  db: { vendor: VendorClient; service: ServiceClient },
  vendorId: string,
  transactionId: string,
  decision: VendorDecision,
): Promise<VendorTransitionResult> {
  const { data: current, error } = await db.vendor
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("id", transactionId)
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (error) {
    console.error("vendor decision: read failed", error.message);
    return { status: "unavailable" };
  }
  if (!current) return { status: "not_found" };

  const rule = RULES[decision];
  const from: readonly string[] = rule.from;
  if (decision === "confirm" && current.status === "confirmed")
    return { status: "ok", row: current };
  if (!from.includes(current.status)) return { status: "not_allowed" };

  const { data: updated, error: updateError } = await db.service
    .from("transactions")
    .update(rule.patch())
    .eq("id", transactionId)
    .eq("vendor_id", vendorId)
    .in("status", [...rule.from])
    .select(TRANSACTION_COLUMNS)
    .maybeSingle();
  if (updateError) {
    console.error("vendor decision: update failed", updateError.message);
    return { status: "unavailable" };
  }
  // A concurrent write moved the row first, so this decision no longer applies.
  if (!updated) return { status: "not_allowed" };

  await recordPaymentAudit(db.service, {
    transactionId,
    kitSlug: updated.kit_slug,
    action: rule.audit,
    detail: { by: "vendor_dashboard" },
  });
  schedulePaymentStatusCallback(updated);
  revalidatePath("/dashboard", "layout");
  return { status: "ok", row: updated };
}
