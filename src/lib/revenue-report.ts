import { sgDayKey } from "@merqo/ui";
import type { RefundedCents } from "@/lib/refunds";
import type { Transaction } from "@/lib/types";

export type DailyRevenue = { date: string; cents: number; count: number };

/** Aggregates confirmed transactions into per-day totals net of refunds, plus counts (Singapore date of the payment, sorted ascending). Non-confirmed transactions are excluded — they haven't become revenue yet. `count` feeds the stats page's transaction-count tile, so it stays derived here rather than requiring a second pass over `transactions` at the call site. */
export function aggregateRevenueByDay(
  transactions: Transaction[],
  refunded: RefundedCents,
): DailyRevenue[] {
  const totals = new Map<string, { cents: number; count: number }>();
  for (const tx of transactions) {
    if (tx.status !== "confirmed") continue;
    const date = sgDayKey(tx.created_at);
    if (!date) continue;
    const prior = totals.get(date) ?? { cents: 0, count: 0 };
    totals.set(date, {
      cents: prior.cents + tx.amount_cents - (refunded.get(tx.id) ?? 0),
      count: prior.count + 1,
    });
  }
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { cents, count }]) => ({ date, cents, count }));
}
