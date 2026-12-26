import { checkoutKind } from "@/lib/checkout-kind";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@merqo/ui/primitives";

import { ElevatedCard, Money } from "@merqo/ui";
import { PaymentLink } from "./payment-link";
import { TransactionStatusBadge } from "../../transactions/transaction-status-badge";
import { RefundedNote } from "../../transactions/refunded-note";
import type { Transaction } from "@/lib/types";

// A claimed payment is hidden as well as a confirmed one: showing the QR after
// the customer says they paid invites a second payment.
export function isStillToBePaid(
  transaction: Transaction,
  bookingCancelled: boolean,
) {
  return transaction.status === "pending" && !bookingCancelled;
}

// `qrMarkup` is rendered by the (server) page via @merqo/ui's `qrSvg` and
// passed down as a plain string, rather than generated here: `qrSvg` is
// async, and an async child cannot be rendered by this page's jsdom test.
export function TransactionStatusCard({
  label,
  transaction,
  qrMarkup,
  bookingCancelled = false,
  payLink,
  refundedCents = {},
}: {
  label: string;
  transaction: Transaction | null;
  qrMarkup: string | null;
  bookingCancelled?: boolean;
  /** `path` is null when there is no hosted pay page yet. Absent when the
   *  payment needs no link, or whether it has one could not be checked. */
  payLink?: { bookingId: string; path: string | null };
  /** Refunded cents per transaction id, null when unreadable. */
  refundedCents?: Record<string, number> | null;
}) {
  return (
    <ElevatedCard className="p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      {!transaction ? (
        <p className="mt-2 text-sm text-muted-foreground">Not yet created.</p>
      ) : (
        <>
          <div className="mt-2 flex items-center gap-2">
            <TransactionStatusBadge
              status={transaction.status}
              bookingCancelled={bookingCancelled}
            />
            <Money
              cents={transaction.amount_cents}
              className="text-sm font-medium"
            />
          </div>
          {refundedCents && (
            <RefundedNote tx={transaction} refundedCents={refundedCents} />
          )}
          {bookingCancelled && transaction.status !== "confirmed" && (
            <p className="mt-3 text-sm font-medium">
              {transaction.status === "claimed"
                ? "Booking cancelled. The customer says they paid, so check if the money arrived."
                : "Booking cancelled. Do not collect this payment."}
            </p>
          )}
          {isStillToBePaid(transaction, bookingCancelled) && (
            <PaymentDisplay
              transaction={transaction}
              label={label}
              qrMarkup={qrMarkup}
            />
          )}
          {payLink && isStillToBePaid(transaction, bookingCancelled) && (
            <PaymentLink
              bookingId={payLink.bookingId}
              transactionId={transaction.id}
              label={label}
              path={payLink.path}
            />
          )}
          <AcceptLink
            transaction={transaction}
            label={label}
            bookingCancelled={bookingCancelled}
          />
        </>
      )}
    </ElevatedCard>
  );
}

// A claimed payment stays reviewable after a cancellation, since the money may
// already have arrived; an unpaid one must not be collected.
function AcceptLink({
  transaction,
  label,
  bookingCancelled,
}: {
  transaction: Transaction;
  label: string;
  bookingCancelled: boolean;
}) {
  const claimed = transaction.status === "claimed";
  if (!claimed && (transaction.status !== "pending" || bookingCancelled))
    return null;
  const text = claimed ? "Review payment" : "Mark as paid";
  return (
    <Button
      asChild
      variant="outline"
      className="mt-3 min-h-11 w-full rounded-xl print:hidden"
    >
      <Link
        href={`/dashboard/confirm/${transaction.id}`}
        aria-label={`${text}: ${label.toLowerCase()}`}
      >
        {text}
      </Link>
    </Button>
  );
}

function PaymentDisplay({
  transaction,
  label,
  qrMarkup,
}: {
  transaction: Transaction;
  label: string;
  qrMarkup: string | null;
}) {
  if (checkoutKind(transaction) === "qr")
    return (
      <div
        className="mt-3 w-40 [&_svg]:h-auto [&_svg]:w-full"
        // SVG from qrSvg() over the transaction's server-built payload, never user text
        dangerouslySetInnerHTML={{ __html: qrMarkup ?? "" }}
      />
    );
  if (transaction.checkout_kind === "image")
    return (
      <Image
        src={transaction.qr_payload}
        alt={label + " payment QR code"}
        width={160}
        height={160}
        unoptimized
        className="mt-3"
      />
    );
  if (transaction.checkout_kind === "link")
    return (
      <a
        href={transaction.qr_payload}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-block underline"
      >
        {transaction.checkout_label ?? "Open payment link"}
      </a>
    );
  return (
    <p className="mt-3 text-sm text-muted-foreground">
      Original payment display unavailable for this older checkout. Check the
      original payment instructions.
    </p>
  );
}
