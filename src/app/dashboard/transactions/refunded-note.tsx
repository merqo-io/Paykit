import { formatMoney } from "@merqo/ui";
import type { Transaction } from "@/lib/types";

// A refund is its own row, so the transaction status stays "confirmed".
export function RefundedNote({
  tx,
  refundedCents,
}: {
  tx: Transaction;
  refundedCents: Record<string, number>;
}) {
  const cents = refundedCents[tx.id] ?? 0;
  if (cents === 0) return null;
  return (
    <span className="text-xs text-muted-foreground">
      {`${cents >= tx.amount_cents ? "Refunded" : "Partly refunded"} ${formatMoney(cents)}`}
    </span>
  );
}
