# admin

## Purpose

merqo-team internal admin console (`/admin`), on the staff portal standard from
`@merqo/ui`: Overview, Vendors, a page per vendor and Activity. It is
read-only; there are no staff write actions.

## Contents

- `(overview)/`: the Overview page and its loading skeleton. Every page uses
  the shared template's wide width, so the tabs share one left edge.
- `vendors/`: the vendor list and the per-vendor page.
- `activity/`: the `admin_audit` log.
- `admin-chrome.tsx`: client wrapper over the shared `AdminShell`: wordmark,
  the tabs `adminTabs` derives from `src/lib/admin-manifest.ts`,
  the server-bound sign-out form and the Next link adapter. The "Admin" pill is
  the shell's default; passing a `badge` element would nest a second pill.
- `layout.tsx`: gates every `/admin` route with `requireAdmin()`, then renders
  `AdminChrome`.
- `recent-activity-table.tsx`: the Overview's recent payments, a carded `DataTable` in
  a Client Component. The vendor cell links to the vendor page only for a
  vendor with a payment config; Kit and When hide on phones.
- `tx-status.ts`: the wording for transaction statuses.
- `contract.test.ts`: `checkAdminContract` against the manifest, tabs and
  routes. `access.test.ts`: every page and the layout refuse before reading.
  `admin-pages.dom.test.tsx`: the pages over an in-memory database.

## Rules

Every page calls `requireAdmin()` first (`aal2`; a password-only session goes
to `/mfa`); `merqoAdminAccess()` in `eslint.config.mjs` enforces it. Each page
renders its own `<main>`. Plans and pricing are not editable here: merqo owns
them. `recordAudit()` lives in `src/lib/admin-audit.ts`; a new action name
needs a label in `LEGACY_ACTIONS` (`src/lib/admin-manifest.ts`).

No page shows customer names or contact details, payment proofs, full account
numbers or UENs, or free text a vendor typed about a customer.

There is no `loading.tsx` at or above `vendors/[id]`, so an unknown vendor
answers 404. That is why the other skeletons sit in route groups.

Primitives come from `@merqo/ui/primitives`; times render in Asia/Singapore.

## Tab title

The Overview exports `metadata.title = "Admin overview"`, which the root
layout's template turns into "Admin overview | PayKit".
`src/app/page-titles.test.ts` checks every admin title.

## Parent

[app](../README.md)
