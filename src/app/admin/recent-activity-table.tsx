"use client";

import Link from "next/link";
import {
  DataTable,
  EmptyState,
  Money,
  Timestamp,
  type DataTableColumn,
} from "@merqo/ui";
import { Badge } from "@merqo/ui/primitives";
import type { TxStatus } from "@/lib/types";
import { TX_STATUS_LABELS } from "@/app/admin/tx-status";

export type RecentActivityRow = {
  id: string;
  vendor_id: string;
  email: string | null;
  kit_slug: string;
  amount_cents: number;
  status: TxStatus;
  created_at: string;
  vendor_href: string | null;
};

// `columns` holds `cell` render callbacks, so `DataTable` has to be rendered
// from a Client Component rather than the server page.
const columns: DataTableColumn<RecentActivityRow>[] = [
  {
    header: "Vendor",
    cell: (tx) =>
      tx.vendor_href ? (
        <Link
          href={tx.vendor_href}
          className="inline-flex min-h-11 items-center font-medium break-all underline-offset-4 hover:underline"
        >
          {tx.email ?? "Not set"}
        </Link>
      ) : (
        <span className="font-medium break-all">{tx.email ?? "Not set"}</span>
      ),
  },
  {
    header: "Kit",
    className: "hidden sm:table-cell",
    cell: (tx) => tx.kit_slug,
  },
  {
    header: "Status",
    cell: (tx) => (
      <Badge variant={tx.status === "confirmed" ? "default" : "secondary"}>
        {TX_STATUS_LABELS[tx.status]}
      </Badge>
    ),
  },
  {
    header: "Amount",
    align: "end",
    cell: (tx) => <Money cents={tx.amount_cents} />,
  },
  {
    header: "When",
    className: "hidden sm:table-cell",
    cell: (tx) => (
      <Timestamp
        value={tx.created_at}
        variant="datetime"
        className="text-muted-foreground"
      />
    ),
  },
];

export function RecentActivityTable({ rows }: { rows: RecentActivityRow[] }) {
  // The shared overview gives this slot no surface of its own.
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <DataTable
        rows={rows}
        columns={columns}
        getRowKey={(tx) => tx.id}
        emptyState={
          <EmptyState
            title="No activity yet"
            description="Payments from every vendor show up here as they happen."
          />
        }
      />
    </div>
  );
}
