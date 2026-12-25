import { bookingIdOf } from "@/lib/cancelled-booking";
import type { createServiceClient } from "@/lib/supabase/server";
import type { Transaction } from "@/lib/types";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

export type HostedBookingState = "payable" | "cancelled" | "unavailable";

/**
 * Whether the hosted pay page may still ask for this payment. Only an unpaid
 * booking payment depends on a booking; every other payment is payable without
 * a read. A booking that cannot be read is "unavailable", never payable, so a
 * cancelled booking's link cannot collect money during an outage. Call only
 * after `loadHostedPayment` has matched the pay token.
 */
export async function readHostedBookingState(
  supabase: ServiceClient,
  row: Pick<Transaction, "kit_slug" | "order_ref" | "status" | "vendor_id">,
): Promise<HostedBookingState> {
  const bookingId = row.status === "pending" ? bookingIdOf(row) : undefined;
  if (!bookingId) return "payable";
  const { data, error } = await supabase
    .from("bookings")
    .select("status")
    .eq("id", bookingId)
    .eq("vendor_id", row.vendor_id)
    .maybeSingle();
  if (error || !data) {
    console.error("hosted pay: booking read failed", error?.message);
    return "unavailable";
  }
  return data.status === "cancelled" ? "cancelled" : "payable";
}
