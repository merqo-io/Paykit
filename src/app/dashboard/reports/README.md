# reports

## Purpose

The Reports page (`/dashboard/reports`, the third nav link): one `PageHeader`
titled "Reports" over two server-rendered tabs. The
active tab comes from `?tab=` (`overview` default, or `earnings`) and the
earnings year from `?year=`; both are Zod-validated in `search-params.ts` and
fall back to safe defaults. A Free vendor (or an unreadable plan) sees only
today's and yesterday's totals by Singapore date on Overview and a lock on
Earnings (which holds the CSV export); a paid plan sees the full chart,
earnings and export. Free never loads the hidden ranges. Every total is net of
refunds (`@/lib/refunds`); a failed refund read goes to the error screen.

## Contents

- `page.tsx` — `ReportsPage({searchParams})` (server, async `searchParams`):
  reads the plan, then fetches only the active tab's data. Paid: Overview
  renders `../stats/revenue-chart` or a dashed `EmptyState`; Earnings renders
  `EarningsPanel`. Free: Overview renders `FreeRevenueSummary` from
  `listConfirmedBetween`; Earnings renders a `ProLock`.
- `free-revenue-summary.tsx` — `FreeRevenueSummary({ today, yesterday })`:
  two `StatTile card`s (today and yesterday, each captioned with its payment count) and a `ProLock` to the plan page
  for the weekly and monthly ranges.
- `search-params.ts` — `parseReportsParams()` (Zod, `.catch` defaults) and
  `reportsHref()`, the single place that builds report URLs. The default
  earnings year is the Singapore year. `search-params.test.ts` covers it.
- `reports-tabs.tsx` — `ReportsTabs`, a Client Component (it passes `Link` to the client-side control): `@merqo/ui` `SegmentedControl` in link mode (`next/link`, `aria-current`), so
  tabs are deep-linkable with no client state.
- `page.dom.test.tsx` — tabs, overview/earnings rendering, year arrow labels and focus ring,
  empty states, param fallbacks, and the Free gates (today/yesterday only,
  locked Earnings, no CSV button, no full-history read), and net-of-refunds
  totals including a failed refund read.
- `earnings/` — the Earnings tab's panel and old-URL redirect (own README).

## Parent

[dashboard](../README.md)

Page chrome here (PageHeader and EmptyState) comes from `@merqo/ui`; PayKit keeps no local copy.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

`search-params.ts` keeps `REPORT_TABS` module-private; only the parser and the `ReportTab` type are exported.

The free-plan Today and Yesterday tiles show amounts through `@merqo/ui` `formatMoney` ("S$4.50").

Signed-out and stale-terms vendors come back here after sign-in or terms acceptance: the page passes its own path and query to `getVendorSession` as `returnTo`.

The default report year comes from the shared `sgDayKey` (Singapore calendar day); the local `sgtDate` is gone.

## Page width

The reports page sits in `PageContainer` from `@merqo/ui` at the `full` width, and carries no `max-w-*` class of its own. Its skeleton is the shared `dashboard/loading.tsx`, the same width.

A booking whose customer details were removed is listed as "Removed"; its
amounts still count.
