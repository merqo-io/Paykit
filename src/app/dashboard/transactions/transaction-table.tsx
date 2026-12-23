"use client";

import Link from "next/link";
import {
  DataTable,
  EmptyState,
  Money,
  Timestamp,
  type DataTableColumn,
} from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";
import { ProofDialog } from "./proof-dialog";
import { RefundDialog } from "./refund-dialog";
import { TransactionStatusBadge } from "./transaction-status-badge";
import type { Transaction } from "@/lib/types";

// The accept screen is where a claimed payment gets marked as received.
function ReviewLink({ tx }: { tx: Transaction }) {
  if (tx.status !== "claimed") return null;
  return (
    <Button asChild variant="outline" size="sm" className="min-h-11 rounded-xl">
      <Link
        href={`/dashboard/confirm/${tx.id}`}
        aria-label={`Review payment ${tx.order_ref}`}
      >
        Review
      </Link>
    </Button>
  );
}

// `columns` holds `cell` render callbacks and `getRowKey` is a function, so
// this has to be a Client Component — a function prop can't cross the
// Server → Client boundary into `@merqo/ui`'s `DataTable` directly from a
// page. Same shape as `admin/vendors/vendors-table.tsx`.
const BASE_COLUMNS: DataTableColumn<Transaction>[] = [
  {
    header: "Kit",
    className: "hidden sm:table-cell",
    cell: (tx) => tx.kit_slug,
  },
  { header: "Reference", cell: (tx) => tx.order_ref },
  {
    header: "Amount",
    align: "end",
    // Status folds under the amount on phones so the row fits ~335px.
    cell: (tx) => (
      <div className="flex flex-col items-end gap-1">
        <Money cents={tx.amount_cents} />
        <span className="sm:hidden">
          <TransactionStatusBadge status={tx.status} />
        </span>
      </div>
    ),
  },
  {
    header: "Status",
    className: "hidden sm:table-cell",
    cell: (tx) => (
      <div className="flex flex-col items-start gap-1">
        <TransactionStatusBadge status={tx.status} />
        <ReviewLink tx={tx} />
      </div>
    ),
  },
  {
    header: "Created",
    className: "hidden sm:table-cell",
    cell: (tx) => <Timestamp value={tx.created_at} variant="date" />,
  },
];

// Refunds are Pro-only, so the column exists or it doesn't — an empty cell
// would still widen the table for a Free vendor.
function canRefund(
  tx: Transaction,
  isPro: boolean,
  refundedCents: Record<string, number>,
) {
  return (
    isPro &&
    tx.status === "confirmed" &&
    (refundedCents[tx.id] ?? 0) < tx.amount_cents
  );
}

// A refund is its own row, so the transaction status stays "confirmed".
function RefundedNote({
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
      {cents >= tx.amount_cents ? "Refunded" : "Partly refunded"}
    </span>
  );
}

function refundColumn(
  refundedCents: Record<string, number>,
): DataTableColumn<Transaction> {
  return {
    header: "Refund",
    className: "hidden sm:table-cell",
    cell: (tx) => (
      <div className="flex flex-col items-start gap-1">
        <RefundedNote tx={tx} refundedCents={refundedCents} />
        {canRefund(tx, true, refundedCents) ? (
          <RefundDialog transactionId={tx.id} />
        ) : null}
      </div>
    ),
  };
}

function proofColumn(
  proofIds: ReadonlySet<string>,
): DataTableColumn<Transaction> {
  return {
    header: "Proof",
    className: "hidden sm:table-cell",
    cell: (tx) =>
      proofIds.has(tx.id) ? <ProofDialog transactionId={tx.id} /> : null,
  };
}

// Phones get one stacked Actions cell instead of separate Proof and Refund
// columns, which together overflow a 390px viewport and clip Refund.
function actionsColumn(
  proofIds: ReadonlySet<string>,
  isPro: boolean,
  refundedCents: Record<string, number>,
): DataTableColumn<Transaction> {
  return {
    header: "Actions",
    className: "sm:hidden",
    cell: (tx) => (
      <div className="flex flex-col items-start gap-2">
        <ReviewLink tx={tx} />
        {proofIds.has(tx.id) ? <ProofDialog transactionId={tx.id} /> : null}
        {isPro ? <RefundedNote tx={tx} refundedCents={refundedCents} /> : null}
        {canRefund(tx, isPro, refundedCents) ? (
          <RefundDialog transactionId={tx.id} />
        ) : null}
      </div>
    ),
  };
}

export function TransactionTable({
  transactions,
  isPro,
  proofIds = [],
  refundedCents = {},
  filtered = false,
}: {
  transactions: Transaction[];
  isPro: boolean;
  /** Ids of rows that have a stored payment screenshot. */
  proofIds?: string[];
  /** Total refunded cents per transaction id. */
  refundedCents?: Record<string, number>;
  /** True when search or filters narrow the list, so empty means "no match". */
  filtered?: boolean;
}) {
  if (transactions.length === 0 && filtered) {
    return (
      <EmptyState
        title="No payments match"
        description="Try a different search or date range."
        actions={
          <Link href="/dashboard/transactions" className="text-sm underline">
            Clear filters
          </Link>
        }
      />
    );
  }
  if (transactions.length === 0) {
    return (
      <EmptyState
        title="No payments yet"
        description="Payments from your kits appear here as customers check out."
      />
    );
  }
  const withProof = new Set(proofIds);
  const columns = [
    ...BASE_COLUMNS,
    ...(withProof.size > 0 ? [proofColumn(withProof)] : []),
    ...(isPro ? [refundColumn(refundedCents)] : []),
    ...(withProof.size > 0 ||
    isPro ||
    transactions.some((tx) => tx.status === "claimed")
      ? [actionsColumn(withProof, isPro, refundedCents)]
      : []),
  ];
  return (
    <div className="min-w-0 overflow-x-auto">
      <DataTable
        rows={transactions}
        columns={columns}
        getRowKey={(tx) => tx.id}
      />
    </div>
  );
}
