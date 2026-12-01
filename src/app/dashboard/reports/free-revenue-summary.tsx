import { ProLock, StatTile, formatMoney } from "@merqo/ui";
import type { DayTotal } from "@/lib/free-limits";

export const FREE_REVENUE_LOCK_LABEL =
  "See weekly and monthly revenue and your best days. Included with Pro.";

const paymentCount = (n: number) => `${n} payment${n === 1 ? "" : "s"}`;

export function FreeRevenueSummary({
  today,
  yesterday,
}: {
  today: DayTotal;
  yesterday: DayTotal;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label="Today"
          value={formatMoney(today.cents)}
          caption={paymentCount(today.count)}
          card
          className="tabular-nums"
        />
        <StatTile
          label="Yesterday"
          value={formatMoney(yesterday.cents)}
          caption={paymentCount(yesterday.count)}
          card
          className="tabular-nums"
        />
      </div>
      <ProLock label={FREE_REVENUE_LOCK_LABEL} href="/dashboard/plan" />
    </div>
  );
}
