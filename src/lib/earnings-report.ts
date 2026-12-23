import { sgDayKey } from "@merqo/ui";
import type { RefundedCents } from "@/lib/refunds";
import type { Booking, Transaction } from "@/lib/types";

export type EarningsAmounts = {
  gross_cents: number;
  refunded_cents: number;
  net_cents: number;
};
export type EarningsMonth = { month: string; net_cents: number };
export type EarningsLine = EarningsAmounts & {
  key: string;
  label: string;
  event_date: string;
};
export type EarningsReport = EarningsAmounts & {
  year: number;
  months: EarningsMonth[];
  lines: EarningsLine[];
};

const NON_BOOKING_LABEL = "Other checkout (no linked booking)";

function indexBookingsByTransactionId(
  bookings: Booking[],
): Map<string, Booking> {
  const index = new Map<string, Booking>();
  for (const booking of bookings) {
    if (booking.deposit_transaction_id) {
      index.set(booking.deposit_transaction_id, booking);
    }
    if (booking.balance_transaction_id) {
      index.set(booking.balance_transaction_id, booking);
    }
  }
  return index;
}

function addToLine(
  lineByKey: Map<string, EarningsLine>,
  line: EarningsLine,
): void {
  const existing = lineByKey.get(line.key);
  if (existing) {
    existing.gross_cents += line.gross_cents;
    existing.refunded_cents += line.refunded_cents;
    existing.net_cents += line.net_cents;
  } else {
    lineByKey.set(line.key, line);
  }
}

function emptyMonths(year: number): EarningsMonth[] {
  return Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${String(i + 1).padStart(2, "0")}`,
    net_cents: 0,
  }));
}

/** Accrual-aware revenue for a given year — tagged by the event the money
 * is for (a linked booking's `event_date`), not the date it was claimed or
 * confirmed. A confirmed transaction with no linked booking (a one-shot,
 * non-booking checkout — paykit also serves those) falls back to its own
 * `created_at` Singapore date instead of being dropped. Revenue only, never profit —
 * paykit never sees a vendor's costs. Deposit and balance transactions on
 * the same booking collapse into one line. A refund reduces the line and month
 * of the payment it belongs to, however much later it was recorded. */
export function buildEarningsReport(
  transactions: Transaction[],
  bookings: Booking[],
  refunded: RefundedCents,
  year: number,
): EarningsReport {
  const bookingByTxId = indexBookingsByTransactionId(bookings);
  const lineByKey = new Map<string, EarningsLine>();
  const monthTotals = new Map<string, number>();
  let grossCents = 0;
  let refundedCents = 0;

  for (const tx of transactions) {
    if (tx.status !== "confirmed") continue;
    const booking = bookingByTxId.get(tx.id);
    const eventDate = booking?.event_date ?? sgDayKey(tx.created_at);
    if (Number(eventDate.slice(0, 4)) !== year) continue;

    const key = booking ? `booking:${booking.id}` : `tx:${tx.id}`;
    const label = booking ? booking.customer_name : NON_BOOKING_LABEL;
    const txRefunded = refunded.get(tx.id) ?? 0;
    const txNet = tx.amount_cents - txRefunded;
    addToLine(lineByKey, {
      key,
      label,
      event_date: eventDate,
      gross_cents: tx.amount_cents,
      refunded_cents: txRefunded,
      net_cents: txNet,
    });

    const monthKey = eventDate.slice(0, 7);
    monthTotals.set(monthKey, (monthTotals.get(monthKey) ?? 0) + txNet);
    grossCents += tx.amount_cents;
    refundedCents += txRefunded;
  }

  const months = emptyMonths(year).map((m) => ({
    ...m,
    net_cents: monthTotals.get(m.month) ?? 0,
  }));
  const lines = [...lineByKey.values()].sort((a, b) =>
    a.event_date.localeCompare(b.event_date),
  );

  return {
    year,
    months,
    lines,
    gross_cents: grossCents,
    refunded_cents: refundedCents,
    net_cents: grossCents - refundedCents,
  };
}
