import {
  ADMIN_VENDOR_STATUSES,
  adminVendorListHref,
  type AdminOverviewMetric,
  formatMoney,
  type AdminOverviewShortcutGroup,
} from "@merqo/ui";

import type {
  PlatformTotals,
  SecurityStats,
  VendorTriage,
} from "@/lib/admin-data";
import type { VendorStatus } from "@/lib/vendor-health";
import { pctChange } from "@/lib/utils";

const UNAVAILABLE = "Unavailable";

const STATUSES: VendorStatus[] = [
  "attention",
  "stuck",
  "quiet",
  "new",
  "healthy",
];

/** A change against the prior period in words. No prior data gives no percentage. */
export function changeText(
  current: number,
  prior: number,
  { days, noun }: { days: number; noun: string },
): string {
  const change = pctChange(current, prior);
  if (change === null) return `No ${noun} in the ${days} days before`;
  if (current === prior) return `Same as the ${days} days before`;
  const percent = Math.round(Math.abs(change));
  const direction = change > 0 ? "Up" : "Down";
  return `${direction} ${percent === 0 ? "less than 1" : percent}% on the ${days} days before`;
}

export function overviewMetrics(totals: PlatformTotals): AdminOverviewMetric[] {
  return [
    {
      label: "Vendors",
      value: String(totals.vendors),
      detail: `${totals.free_vendors} Free, ${totals.pro_vendors} Pro`,
      href: "/admin/vendors",
    },
    {
      label: "Transactions",
      value: String(totals.transactions),
      detail: "All time",
    },
    {
      label: "Confirmed, 7 days",
      value: String(totals.confirmed_7d),
      detail: changeText(totals.confirmed_7d, totals.confirmed_prev_7d, {
        days: 7,
        noun: "confirmed payments",
      }),
    },
    {
      label: "Confirmed volume, 30 days",
      value: formatMoney(totals.confirmed_volume_cents_30d),
      detail: changeText(
        totals.confirmed_volume_cents_30d,
        totals.confirmed_volume_cents_prev_30d,
        { days: 30, noun: "confirmed volume" },
      ),
    },
    {
      label: "Refunds, 30 days",
      value: String(totals.refund_count_30d),
      detail: `${formatMoney(totals.refund_volume_cents_30d)} refunded`,
    },
  ];
}

/** A failed read shows as unavailable, never as a zero. */
export function overviewShortcuts(
  triage: VendorTriage | null,
  security: SecurityStats | null,
): AdminOverviewShortcutGroup[] {
  return [
    {
      title: "Vendors by status",
      items: STATUSES.map((status) => ({
        label: ADMIN_VENDOR_STATUSES[status].label,
        value: triage ? String(triage.counts[status]) : UNAVAILABLE,
        href: adminVendorListHref("/admin/vendors", {
          q: "",
          status,
          filters: {},
          page: 1,
        }),
      })),
    },
    {
      title: "Security, last 24 hours",
      items: [
        {
          label: "Failed sign-ins",
          value: security ? String(security.failed_auth_24h) : UNAVAILABLE,
        },
        {
          label: "Rate-limited kits",
          value: security
            ? String(security.rate_limited_kits_24h)
            : UNAVAILABLE,
        },
      ],
    },
  ];
}
