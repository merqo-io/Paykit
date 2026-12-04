import type { createServerClient } from "@/lib/supabase/server";

type VendorClient = Awaited<ReturnType<typeof createServerClient>>;

/** Refunded cents per transaction id; empty on a read failure so the list still renders. */
export async function refundedCentsByTransaction(
  supabase: VendorClient,
  transactionIds: string[],
): Promise<Record<string, number>> {
  if (transactionIds.length === 0) return {};
  const { data, error } = await supabase
    .from("refunds")
    .select("transaction_id, refunded_amount_cents")
    .in("transaction_id", transactionIds);
  if (error) {
    console.error("refunded totals: read failed", error.message);
    return {};
  }
  const totals: Record<string, number> = {};
  for (const row of data ?? []) {
    totals[row.transaction_id] =
      (totals[row.transaction_id] ?? 0) + row.refunded_amount_cents;
  }
  return totals;
}
