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
import { listHref } from "@/app/admin/list-params";

export type RecentActivityRow = {
  id: string;
  vendor_id: string;
  email: string | null;
  kit_slug: string;
  amount_cents: number;
  status: TxStatus;
  created_at: string;
};

// API status values are unchanged; only the displayed wording differs.
const STATUS_LABELS: Record<TxStatus, string> = {
  pending: "Awaiting payment",
  claimed: "Marked paid",
  confirmed: "Received",
};

// `columns` holds `cell` render callbacks, so `DataTable` has to be rendered
// from a Client Component rather than the server page.
const columns: DataTableColumn<RecentActivityRow>[] = [
  {
    header: "Vendor",
    cell: (tx) => (
      <Link
        href={listHref("/admin/vendors", { q: tx.vendor_id })}
        className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline"
      >
        {tx.email ?? "Not set"}
      </Link>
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
        {STATUS_LABELS[tx.status]}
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
  return (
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
  );
}
