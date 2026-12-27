import { EmptyState, Money, Timestamp } from "@merqo/ui";
import { Badge } from "@merqo/ui/primitives";

import { TX_STATUS_LABELS } from "@/app/admin/tx-status";
import type { VendorDetail } from "@/lib/admin-data";

export function PaymentsPanel({
  payments,
}: {
  payments: VendorDetail["payments"];
}) {
  if (payments.length === 0) {
    return <EmptyState size="compact" title="No payments yet." />;
  }
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {payments.map((payment) => (
        <li
          key={payment.id}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm"
        >
          <Timestamp
            value={payment.createdAt}
            variant="datetime"
            className="text-muted-foreground tabular-nums"
          />
          <span className="ml-auto flex items-center gap-3">
            <span className="text-muted-foreground">{payment.kitSlug}</span>
            <Badge
              variant={payment.status === "confirmed" ? "default" : "secondary"}
            >
              {TX_STATUS_LABELS[payment.status]}
            </Badge>
            <Money cents={payment.amountCents} />
          </span>
        </li>
      ))}
    </ul>
  );
}
