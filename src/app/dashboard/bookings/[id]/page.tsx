import type { Metadata } from "next";
import { BookingIdCopy } from "./booking-id-copy";
import { checkoutKind } from "@/lib/checkout-kind";
import { RecoverDepositButton } from "./recover-deposit-button";
import { notFound } from "next/navigation";
import {
  ElevatedCard,
  formatDate,
  Money,
  PageContainer,
  PageHeader,
  qrSvg,
  Section,
  Timestamp,
} from "@merqo/ui";
import { getVendorSession } from "@/lib/vendor-session";
import { getBooking } from "@/lib/bookings";
import { getTransaction } from "@/lib/transactions";
import { readBookingPayPaths } from "@/lib/booking-pay-link";
import { displayQrPayload } from "@/lib/booking-qr";
import { getInquiryForBooking } from "@/lib/inquiry-inbox";
import { readVendorPlan } from "@/lib/vendor-entitlement";
import { readRefundedCents } from "../../transactions/refunded-totals";
import { RefundsUnavailable } from "../../transactions/refunds-unavailable";
import { BookingStatusBadge, BalanceDueIndicator } from "../booking-badges";
import { TermsSnapshot } from "../inquiry-badges";
import { CustomerPhone } from "../customer-phone";
import {
  isStillToBePaid,
  TransactionStatusCard,
} from "./transaction-status-card";
import { CreateBalanceCheckoutButton } from "./create-balance-checkout-button";
import { CancelBookingDialog } from "./cancel-booking-dialog";
import { RescheduleBookingDialog } from "./reschedule-booking-dialog";
import { PrintBookingButton } from "./print-booking-button";
import { CustomerDetailsRemoval } from "./customer-details-removal";
import { readRemovalCheck } from "./removal-check";

export const metadata: Metadata = {
  title: "Booking",
};

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await getVendorSession(
    `/dashboard/bookings/${encodeURIComponent(id)}`,
  );
  const booking = await getBooking(user.id, id);
  if (!booking) notFound();

  const [depositTx, balanceTx, inquiry, plan, removalCheck] = await Promise.all(
    [
      booking.deposit_transaction_id
        ? getTransaction(user.id, booking.deposit_transaction_id)
        : Promise.resolve(null),
      booking.balance_transaction_id
        ? getTransaction(user.id, booking.balance_transaction_id)
        : Promise.resolve(null),
      getInquiryForBooking(user.id, booking.id),
      readVendorPlan(supabase, user.id),
      readRemovalCheck(supabase, booking),
    ],
  );

  const cancelled = booking.status === "cancelled";
  const [depositQr, balanceQr] = await Promise.all(
    [depositTx, balanceTx].map((tx) =>
      tx && isStillToBePaid(tx, cancelled) && checkoutKind(tx) === "qr"
        ? qrSvg(displayQrPayload(tx))
        : Promise.resolve(null),
    ),
  );
  // Only a received payment can be refunded, so only those need a total.
  const refundedCents = await readRefundedCents(
    supabase,
    [depositTx, balanceTx].flatMap((tx) =>
      tx?.status === "confirmed" ? [tx.id] : [],
    ),
  );

  const payPaths = await readBookingPayPaths(
    supabase,
    user.id,
    [depositTx, balanceTx].flatMap((tx) =>
      tx && isStillToBePaid(tx, cancelled) ? [tx.id] : [],
    ),
  );

  const payLinkFor = (tx: typeof depositTx) =>
    tx && tx.id in payPaths
      ? { bookingId: booking.id, path: payPaths[tx.id] ?? null }
      : undefined;

  const canCreateBalanceCheckout =
    booking.status !== "cancelled" &&
    Boolean(booking.deposit_transaction_id) &&
    !booking.balance_transaction_id;

  return (
    <PageContainer width="form" className="space-y-6">
      <PageHeader
        responsive
        title={booking.customer_name}
        description={`Event on ${formatDate(booking.event_date)}`}
        className="mb-0"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <BookingStatusBadge status={booking.status} />
            <BalanceDueIndicator booking={booking} />
            <PrintBookingButton />
          </div>
        }
      />

      <ElevatedCard className="p-6">
        <Section title="Customer">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Phone</dt>
            <dd>
              <CustomerPhone phone={booking.customer_phone} />
            </dd>
            {inquiry && (
              <>
                <dt className="text-muted-foreground">Booking terms</dt>
                <dd>
                  <TermsSnapshot inquiry={inquiry} />
                </dd>
              </>
            )}
          </dl>
        </Section>
      </ElevatedCard>

      <ElevatedCard className="p-6">
        <Section title="Amounts">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm tabular-nums">
            <dt className="text-muted-foreground">Total</dt>
            <dd>
              <Money cents={booking.total_amount_cents} />
            </dd>
            <dt className="text-muted-foreground">Deposit</dt>
            <dd>
              <Money cents={booking.deposit_amount_cents} />
            </dd>
            <dt className="text-muted-foreground">Balance</dt>
            <dd>
              <Money cents={booking.balance_amount_cents} />
            </dd>
            <dt className="text-muted-foreground">Balance due</dt>
            <dd>
              <Timestamp value={booking.balance_due_date} variant="date" />
            </dd>
          </dl>
        </Section>
      </ElevatedCard>

      <ElevatedCard className="p-6">
        <Section title="Booking ID">
          <div className="flex items-center gap-2 text-sm">
            <code
              className="min-w-0 truncate font-mono text-xs text-muted-foreground"
              title={booking.id}
            >
              {booking.id}
            </code>
            <BookingIdCopy bookingId={booking.id} />
          </div>
          <p className="text-xs text-muted-foreground">
            Paste this into your QKit event&rsquo;s payment settings to show
            this booking&rsquo;s live deposit and balance status there.
          </p>
        </Section>
      </ElevatedCard>

      <div className="grid gap-4 sm:grid-cols-2">
        <TransactionStatusCard
          label="Deposit"
          transaction={depositTx}
          qrMarkup={depositQr}
          payLink={payLinkFor(depositTx)}
          bookingCancelled={cancelled}
          refundedCents={refundedCents}
        />
        <TransactionStatusCard
          label="Balance"
          transaction={balanceTx}
          qrMarkup={balanceQr}
          payLink={payLinkFor(balanceTx)}
          bookingCancelled={cancelled}
          refundedCents={refundedCents}
        />
      </div>

      {refundedCents === null && <RefundsUnavailable />}

      {booking.status !== "cancelled" && (
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          {!booking.deposit_transaction_id && (
            <RecoverDepositButton bookingId={booking.id} />
          )}
          {canCreateBalanceCheckout && (
            <CreateBalanceCheckoutButton bookingId={booking.id} />
          )}
          <RescheduleBookingDialog
            bookingId={booking.id}
            eventDate={booking.event_date}
            balanceDueDate={booking.balance_due_date}
          />
          <CancelBookingDialog
            bookingId={booking.id}
            depositTx={depositTx}
            balanceTx={balanceTx}
            isPro={plan !== "free"}
            refundedCents={refundedCents}
          />
        </div>
      )}

      <CustomerDetailsRemoval booking={booking} check={removalCheck} />
    </PageContainer>
  );
}
