import { readAllRows } from "@/lib/read-all-rows";
import { createServerClient } from "@/lib/supabase/server";

/** Refunded cents by transaction id. */
export type RefundedCents = ReadonlyMap<string, number>;

/**
 * Every refund on the vendor's payments, summed per transaction. Throws on a
 * failed read: totals without refunds would pass gross revenue off as net.
 */
export async function listRefundedCents(
  vendorId: string,
): Promise<RefundedCents> {
  const supabase = await createServerClient();
  const rows = await readAllRows((from, to) =>
    supabase
      .from("refunds")
      .select(
        "transaction_id, refunded_amount_cents, transactions!inner(vendor_id)",
      )
      .eq("transactions.vendor_id", vendorId)
      .order("id")
      .range(from, to),
  );
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(
      row.transaction_id,
      (totals.get(row.transaction_id) ?? 0) + row.refunded_amount_cents,
    );
  }
  return totals;
}
