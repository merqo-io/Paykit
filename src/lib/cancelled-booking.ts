import type { createServerClient } from "@/lib/supabase/server";
import type { Transaction, TxStatus } from "@/lib/types";

type VendorClient = Awaited<ReturnType<typeof createServerClient>>;

export type PaymentLabelStatus = TxStatus | "cancelled";

/**
 * Only an unpaid payment reads as cancelled: once the customer says they paid,
 * the money may really have arrived, so the stored status has to stay visible.
 */
export function paymentLabelStatus(
  status: TxStatus,
  bookingCancelled: boolean,
): PaymentLabelStatus {
  return status === "pending" && bookingCancelled ? "cancelled" : status;
}

// The order_ref rather than the booking's transaction-id columns, because a
// checkout whose linking step failed has no column pointing at it.
const BOOKING_REF = /^booking:([0-9a-f-]{36}):(?:deposit|balance)$/i;

export function bookingIdOf(tx: Pick<Transaction, "kit_slug" | "order_ref">) {
  if (tx.kit_slug !== "paykit") return undefined;
  return BOOKING_REF.exec(tx.order_ref)?.[1];
}

/**
 * Ids of the unpaid payments whose booking is cancelled, through the vendor's
 * own RLS client. A failed read gives none, so rows keep their stored label.
 */
export async function readCancelledPaymentIds(
  supabase: VendorClient,
  transactions: Transaction[],
): Promise<string[]> {
  const unpaid = transactions.flatMap((tx) => {
    const bookingId = tx.status === "pending" ? bookingIdOf(tx) : undefined;
    return bookingId ? [{ id: tx.id, bookingId }] : [];
  });
  if (unpaid.length === 0) return [];
  const { data, error } = await supabase
    .from("bookings")
    .select("id")
    .eq("status", "cancelled")
    .in("id", [...new Set(unpaid.map((row) => row.bookingId))]);
  if (error) {
    console.error("cancelled bookings: read failed", error.message);
    return [];
  }
  const cancelled = new Set((data ?? []).map((row) => row.id));
  return unpaid.flatMap((row) =>
    cancelled.has(row.bookingId) ? [row.id] : [],
  );
}
