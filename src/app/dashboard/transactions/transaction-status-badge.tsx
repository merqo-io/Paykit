import { InfoTooltip, StatusBadge } from "@merqo/ui";
import {
  paymentLabelStatus,
  type PaymentLabelStatus,
} from "@/lib/cancelled-booking";
import type { TxStatus } from "@/lib/types";

// `claimed` keeps the mint accent because it needs the vendor's attention
// (pending→claimed→confirmed, see `@/lib/tx-state`).
const STATUS_CONFIG: Record<
  PaymentLabelStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Awaiting payment",
    className: "text-secondary border-secondary/35 bg-secondary/12",
  },
  claimed: {
    label: "Marked paid",
    className: "text-mint border-mint/35 bg-mint/12",
  },
  confirmed: {
    label: "Received",
    className: "text-primary border-primary/35 bg-primary/12",
  },
  cancelled: {
    label: "Booking cancelled",
    className: "text-muted-foreground border-border bg-muted",
  },
};

// trigger="tap" (not InfoTooltip's "hover" default): hover has no touch equivalent, and vendors mostly check this on a phone.
const STATUS_HINT: Record<PaymentLabelStatus, string> = {
  pending: "The customer hasn't marked this as paid yet.",
  claimed:
    "The customer says they've paid. Check the money actually landed, then confirm it.",
  confirmed: "You've confirmed the money arrived. This can't be undone.",
  cancelled:
    "This booking was cancelled and the customer hasn't marked this as paid. Don't ask for payment.",
};

export function TransactionStatusBadge({
  status,
  bookingCancelled = false,
}: {
  status: TxStatus;
  bookingCancelled?: boolean;
}) {
  const shown = paymentLabelStatus(status, bookingCancelled);
  return (
    <span className="inline-flex items-center gap-1">
      <StatusBadge status={shown} config={STATUS_CONFIG} />
      <InfoTooltip
        content={STATUS_HINT[shown]}
        ariaLabel={`What "${STATUS_CONFIG[shown].label}" means`}
        trigger="tap"
      />
    </span>
  );
}
