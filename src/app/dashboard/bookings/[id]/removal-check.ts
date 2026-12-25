import type { getVendorSession } from "@/lib/vendor-session";
import type { Booking } from "@/lib/types";

type VendorClient = Awaited<ReturnType<typeof getVendorSession>>["supabase"];

export type RemovalCheck = {
  claimed: boolean;
  unrefunded: boolean;
  refund_reason: boolean;
};

/** Only a finished booking that still has its details can have them removed. */
export function canRemoveDetails(booking: Booking): boolean {
  return (
    !booking.customer_details_removed_at &&
    (booking.status === "cancelled" || booking.status === "fully_paid")
  );
}

/** Null when there is nothing to remove, or the payments could not be read. */
export async function readRemovalCheck(
  supabase: VendorClient,
  booking: Booking,
): Promise<RemovalCheck | null> {
  if (!canRemoveDetails(booking)) return null;
  const { data, error } = await supabase.rpc("booking_removal_check", {
    p_booking_id: booking.id,
  });
  if (error) {
    console.error("booking removal check failed", error.code);
    return null;
  }
  return data?.[0] ?? null;
}
