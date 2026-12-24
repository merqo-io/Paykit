import { Timestamp } from "@merqo/ui";
import type { Booking } from "@/lib/types";
import { canRemoveDetails, type RemovalCheck } from "./removal-check";
import { RemoveCustomerDetailsDialog } from "./remove-customer-details-dialog";

export function CustomerDetailsRemoval({
  booking,
  check,
}: {
  booking: Booking;
  check: RemovalCheck | null;
}) {
  if (booking.customer_details_removed_at) {
    return (
      <p className="text-sm text-muted-foreground">
        Customer details removed on{" "}
        <Timestamp value={booking.customer_details_removed_at} variant="date" />
      </p>
    );
  }
  // A claimed payment is still to be checked, possibly with the customer.
  if (!canRemoveDetails(booking) || check?.claimed) return null;
  return (
    <div className="print:hidden">
      <RemoveCustomerDetailsDialog
        bookingId={booking.id}
        // Unread payments are treated as possibly owing a refund.
        warnRefund={check?.unrefunded ?? true}
        warnReason={check?.refund_reason ?? false}
      />
    </div>
  );
}
