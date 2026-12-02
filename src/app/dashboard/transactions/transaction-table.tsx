"use client";

import Link from "next/link";
import {
  DataTable,
  EmptyState,
  Money,
  Timestamp,
  type DataTableColumn,
} from "@merqo/ui";
import { ProofDialog } from "./proof-dialog";
import { RefundDialog } from "./refund-dialog";
import { TransactionStatusBadge } from "./transaction-status-badge";
import type { Transaction } from "@/lib/types";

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
    cell: (tx) => <TransactionStatusBadge status={tx.status} />,
  },
  {
    header: "Created",
    className: "hidden sm:table-cell",
    cell: (tx) => <Timestamp value={tx.created_at} variant="date" />,
  },
];

// Refunds are Pro-only, so the column exists or it doesn't — an empty cell
// would still widen the table for a Free vendor.
function canRefund(tx: Transaction, isPro: boolean) {
  return isPro && tx.status === "confirmed";
}

const REFUND_COLUMN: DataTableColumn<Transaction> = {
  header: "Refund",
  className: "hidden sm:table-cell",
  cell: (tx) =>
    canRefund(tx, true) ? <RefundDialog transactionId={tx.id} /> : null,
};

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
): DataTableColumn<Transaction> {
  return {
    header: "Actions",
    className: "sm:hidden",
    cell: (tx) => (
      <div className="flex flex-col items-start gap-2">
        {proofIds.has(tx.id) ? <ProofDialog transactionId={tx.id} /> : null}
        {canRefund(tx, isPro) ? <RefundDialog transactionId={tx.id} /> : null}
      </div>
    ),
  };
}

export function TransactionTable({
  transactions,
  isPro,
  proofIds = [],
  filtered = false,
}: {
  transactions: Transaction[];
  isPro: boolean;
  /** Ids of rows that have a stored payment screenshot. */
  proofIds?: string[];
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
    ...(isPro ? [REFUND_COLUMN] : []),
    ...(withProof.size > 0 || isPro ? [actionsColumn(withProof, isPro)] : []),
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
