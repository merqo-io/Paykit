import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import {
  AdminVendorList,
  parseAdminVendorListParams,
  Timestamp,
  type AdminSearchParams,
  type DataTableColumn,
} from "@merqo/ui";
import { Badge } from "@merqo/ui/primitives";

import { requireAdmin } from "@/lib/admin";
import { listVendors, type AdminVendorListRow } from "@/lib/admin-data";
import { STALL_NAMES_NOTICE } from "@/lib/admin-stalls";
import { loadFailed } from "@/lib/load-failed";

export const metadata: Metadata = {
  title: "Vendors",
};

export const revalidate = 0;

const COLUMNS: DataTableColumn<AdminVendorListRow>[] = [
  {
    header: "Payee",
    cell: (v) => v.payeeName ?? "Not set",
  },
  {
    header: "Plan",
    cell: (v) =>
      v.plan === "pro" ? (
        <Badge variant="default">Pro</Badge>
      ) : (
        <Badge variant="outline">Free</Badge>
      ),
  },
  {
    header: "Transactions",
    cell: (v) => v.transactionCount,
    align: "end",
    className: "tabular-nums",
  },
  {
    header: "Confirmed, 30 days",
    cell: (v) => v.confirmedCount30d,
    align: "end",
    className: "tabular-nums",
  },
  {
    header: "Refunds, 30 days",
    cell: (v) => v.refundCount30d,
    align: "end",
    className: "tabular-nums",
  },
  {
    header: "Last confirmed payment",
    cell: (v) =>
      v.lastConfirmedAt ? (
        <Timestamp
          value={v.lastConfirmedAt}
          variant="date"
          className="whitespace-nowrap"
        />
      ) : (
        "None yet"
      ),
  },
  {
    header: "Joined",
    cell: (v) => (
      <Timestamp
        value={v.createdAt}
        variant="date"
        className="whitespace-nowrap"
      />
    ),
  },
];

export default async function AdminVendorsPage({
  searchParams,
}: {
  searchParams: Promise<AdminSearchParams>;
}) {
  await requireAdmin();

  const state = parseAdminVendorListParams(await searchParams);
  const result = await listVendors(state).catch(loadFailed);

  return (
    <AdminVendorList
      state={state}
      result={result}
      columns={COLUMNS}
      description={
        result?.stallNamesFailed
          ? `${STALL_NAMES_NOTICE} Most urgent first. Search by email, payee name or ID.`
          : "Most urgent first. Search by email, stall name, payee name or ID."
      }
      LinkComponent={Link}
      FormComponent={Form}
    />
  );
}
