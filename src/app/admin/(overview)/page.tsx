import type { Metadata } from "next";
import Link from "next/link";
import { AdminOverview, EmptyState } from "@merqo/ui";

import {
  overviewMetrics,
  overviewShortcuts,
} from "@/app/admin/(overview)/overview-content";
import { RecentActivityTable } from "@/app/admin/recent-activity-table";
import { requireAdmin } from "@/lib/admin";
import {
  platformTotals,
  recentActivity,
  securityStats,
  vendorTriage,
} from "@/lib/admin-data";
import { STALL_NAMES_NOTICE } from "@/lib/admin-stalls";
import { loadFailed } from "@/lib/load-failed";

export const metadata: Metadata = {
  title: "Admin overview",
};

export const revalidate = 0;

export default async function AdminOverviewPage() {
  await requireAdmin();

  const [totals, activity, security, triage] = await Promise.all([
    platformTotals().catch(loadFailed),
    recentActivity(15).catch(loadFailed),
    securityStats().catch(loadFailed),
    vendorTriage().catch(loadFailed),
  ]);

  return (
    <AdminOverview
      description={triage?.stallNamesFailed ? STALL_NAMES_NOTICE : undefined}
      attention={triage && triage.attention}
      metrics={totals && overviewMetrics(totals)}
      activity={{
        title: "Recent activity across all vendors",
        content: activity ? (
          <RecentActivityTable rows={activity} />
        ) : (
          <EmptyState
            title="Could not load recent activity"
            description="Reload the page to try again."
          />
        ),
      }}
      shortcuts={overviewShortcuts(triage, security)}
      retryHref="/admin"
      LinkComponent={Link}
    />
  );
}
