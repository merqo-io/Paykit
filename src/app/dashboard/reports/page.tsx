import type { ReactNode } from "react";
import type { Metadata } from "next";
import { EmptyState, PageContainer, PageHeader, ProLock } from "@merqo/ui";
import { getVendorSession } from "@/lib/vendor-session";
import { pathWithSearch } from "@/lib/return-to";
import { readVendorPlan } from "@/lib/vendor-entitlement";
import {
  freeRevenueWindow,
  isPaidPlan,
  sumFreeRevenue,
} from "@/lib/free-limits";
import { listAllTransactions, listConfirmedBetween } from "@/lib/transactions";
import { listAllBookings } from "@/lib/bookings";
import { listRefundedCents } from "@/lib/refunds";
import { buildEarningsReport } from "@/lib/earnings-report";
import { aggregateRevenueByDay } from "@/lib/revenue-report";
import { RevenueChart } from "../stats/revenue-chart";
import { FreeRevenueSummary } from "./free-revenue-summary";
import { EarningsPanel } from "./earnings/earnings-panel";
import { ReportsTabs } from "./reports-tabs";
import { parseReportsParams } from "./search-params";

export const metadata: Metadata = {
  title: "Reports",
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const { supabase, user } = await getVendorSession(
    pathWithSearch("/dashboard/reports", rawParams),
  );
  const { tab, year } = parseReportsParams(rawParams);
  const isPaid = isPaidPlan(await readVendorPlan(supabase, user.id));

  // Only the active tab's data is fetched, and Free never loads beyond today and yesterday.
  let content: ReactNode;
  if (!isPaid) {
    if (tab === "overview") {
      const { startIso, endIso } = freeRevenueWindow();
      const [transactions, refunded] = await Promise.all([
        listConfirmedBetween(user.id, startIso, endIso),
        listRefundedCents(user.id),
      ]);
      const totals = sumFreeRevenue(transactions, refunded);
      content = <FreeRevenueSummary {...totals} />;
    } else {
      content = (
        <ProLock
          label="Best days and hours, plus CSV export for your accountant. Included with Pro."
          href="/dashboard/plan"
        />
      );
    }
  } else if (tab === "overview") {
    const [transactions, refunded] = await Promise.all([
      listAllTransactions(user.id),
      listRefundedCents(user.id),
    ]);
    const data = aggregateRevenueByDay(transactions, refunded);
    content =
      data.length === 0 ? (
        <EmptyState
          title="No revenue yet"
          description="Confirmed payments show up here as revenue by day."
        />
      ) : (
        <RevenueChart data={data} />
      );
  } else {
    const [transactions, bookings, refunded] = await Promise.all([
      listAllTransactions(user.id),
      listAllBookings(user.id),
      listRefundedCents(user.id),
    ]);
    content = (
      <EarningsPanel
        report={buildEarningsReport(transactions, bookings, refunded, year)}
        year={year}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        responsive
        title="Reports"
        description="Revenue from confirmed payments across every kit, after refunds."
      />
      <ReportsTabs active={tab} />
      {content}
    </PageContainer>
  );
}
