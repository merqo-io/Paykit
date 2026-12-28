# (overview)

## Purpose

The `/admin` Overview. The route group keeps its loading skeleton away from the
vendor page.

## Contents

- `page.tsx`: the shared `AdminOverview`: vendors needing attention or stuck
  (first five, then a link to the filtered list), five key numbers, the latest
  payments across vendors, and shortcut counts by vendor status plus failed
  bearer sign-ins and rate-limited kits in the last 24 hours. A failed read
  shows as an error or "Unavailable", never as zero.
- `overview-content.ts`: maps the loaded totals, triage and security counts to
  the template's metrics and shortcuts; a change against the prior period is
  said in words, with no percentage when the prior period had none.
- `loading.tsx`: the shared `AdminOverviewSkeleton`.

## Parent

[admin](../README.md)
