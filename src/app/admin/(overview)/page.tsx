import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import {
  platformTotals,
  recentActivity,
  securityStats,
} from "@/lib/admin-data";
import { PageHeader, Section, StatTile, formatMoney } from "@merqo/ui";
import { pctChange } from "@/lib/utils";
import { RecentActivityTable } from "@/app/admin/recent-activity-table";

export const metadata: Metadata = {
  title: "Admin overview",
};

export const revalidate = 0;

export default async function AdminOverviewPage() {
  await requireAdmin();

  const [totals, activity, security] = await Promise.all([
    platformTotals(),
    recentActivity(15),
    securityStats(),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-5 py-7">
      <PageHeader responsive title="Overview" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile
          label="Vendors"
          value={String(totals.vendors)}
          caption={`${totals.free_vendors} Free, ${totals.pro_vendors} Pro`}
          className="col-span-2 lg:col-span-1"
          card
        />
        <StatTile
          label="Transactions"
          value={String(totals.transactions)}
          card
        />
        <StatTile
          label="Confirmed · 7d"
          value={String(totals.confirmed_7d)}
          delta={pctChange(totals.confirmed_7d, totals.confirmed_prev_7d)}
          deltaTooltip="vs. the prior 7 days"
          card
        />
        <StatTile
          label="Confirmed volume · 30d"
          value={formatMoney(totals.confirmed_volume_cents_30d)}
          delta={pctChange(
            totals.confirmed_volume_cents_30d,
            totals.confirmed_volume_cents_prev_30d,
          )}
          deltaTooltip="vs. the prior 30 days"
          card
        />
        <StatTile
          label="Refunds · 30d"
          value={String(totals.refund_count_30d)}
          caption={formatMoney(totals.refund_volume_cents_30d)}
          card
        />
      </div>

      <Section title="Security">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatTile
            label="Failed sign-ins, last 24h"
            value={String(security.failed_auth_24h)}
            card
          />
          <StatTile
            label="Rate-limited kits · 24h"
            value={String(security.rate_limited_kits_24h)}
            card
          />
        </div>
      </Section>

      <Section title="Recent activity across all vendors">
        <RecentActivityTable rows={activity} />
      </Section>
    </main>
  );
}
