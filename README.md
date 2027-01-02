# PayKit

The merqo family's shared payment engine. A vendor sets up their payment
method once here — a generated PayNow QR, or their own BYO payment
link/QR image — and any merqo kit can then request a checkout + track
payment status for that vendor over PayKit's HTTP API. PayKit never
touches funds — it renders the checkout the customer pays through in
their own bank/payment app, and a human confirms receipt. Only QKit may read a
vendor's config over `GET /api/v1/vendors/{vendor_id}/config` (bearer-secret
authenticated); there is no write API, so payout details are set only in the
dashboard — see
`src/app/api/v1/vendors/[vendor_id]/config/README.md`. A kit can send a vendor to `/dashboard/config?return_to=<address>`; a signed-out vendor keeps that address through sign-in (as a same-origin `next` path, validated by `safeNextPath` and `familyReturnUrl` in `src/lib/return-to.ts`) and gets a "Back to your booth" button after saving. Design values for the public pages are in `DESIGN.md`, which lists no open items. A vendor setting up
their own BYO payment link/QR picks from a four-card preset directory
(Stripe Payment Link, HitPay Payment Link, PayLah! QR, or Other/Custom —
`src/app/dashboard/config/pointer-presets.ts`) that shows tailored
"where to find this" instructions and, for Stripe/HitPay, a soft warning
if the pasted link doesn't look right; it's UI/copy only, no PSP
integration and no new database column. Display font is
Fraunces (`src/app/layout.tsx`), the shared family face every merqo kit
now uses — see `docs/business/2026-08-13-typography-family-standard.md`
in the workspace root for why. Brand theme is "Banknote Engrave"
(engraved teal-green primary, warm-grey secondary — was steel-blue until
2026-08-25, changed since it read too close to the primary's own hue) as
of 2026-08-19 — see `globals.css`'s own header comment; `src/lib/brand-mark.ts`'s
ImageResponse-generated favicon/apple-touch-icon carries the same rebrand.

A kit can also send a vendor to `/dashboard/confirm/<transactionId>` or `/dashboard/confirm?kit=<slug>&order_ref=<ref>` to accept or decline a payment on their phone, or to `/dashboard/counter/<transactionId>` for a full-screen PayNow QR with "Mark paid" (a customer's claim there links to its confirm page to check the screenshot). Both take an optional `return_to` (same rules as above); after the action the vendor is redirected there, or sees a done state with a "Back" link. See `src/app/dashboard/confirm/README.md` and `src/app/dashboard/counter/README.md`. A kit can instead take the decision on its own screen and relay it with `POST /api/v1/checkout/{id}/vendor-decision`, showing the `accept_warning` from the evidence response before an Accept.

Vendors reach the same accept screen inside PayKit from a claimed row's Review link on Payments and from the payment cards on a booking. A booking card shows the payment QR, image or link only while the payment is still to be paid. Forms keep what was typed when a save fails.

The public landing is in pre-launch mode, headlined "Get paid by PayNow. Know who has paid.": an "Early access" badge, a hero with a switchable Waiting/Paid/Confirmed pay-card object, a three-step payment story on an iPhone and a vendor tablet (steps follow scroll on wide screens and are tapped through on narrow ones), an "After the payment" sample ledger and report, three FAQ rows linking to `/faq`, a closing "Join the waitlist" CTA, and no published price (pilot notice only, carried by the FAQ rather than a benefit tile). Sign-in and the dashboard stay reachable by direct URL. When signed in, the landing, About and FAQ nav shows a Dashboard link and the shared `LandingAccountNav` (Dashboard link and account menu with Sign out), named from the vendor profile's stall name. Landing surfaces (checkout card, FAQ rows) use one small `rounded-lg` radius and the landing has no glow or background wash, per the shared public page rules. During a festival run (the Chinese New Year, Hari Raya Puasa, National Day, Deepavali and Christmas runs, on Singapore dates) the dashboard and the sign-in page carry festive decorations, and the account menu offers a per-device Subtle, Colour or Off choice; public pages, the counter screen, the admin console and print stay plain. On wide screens the background pattern also runs down the side margins, fading out before it reaches the content or the side rail. `@merqo/ui` is pinned to merqo-ui commit 93b4f1a (v0.89.0), which supplies those components and whose `AppLinkProvider` is mounted once in the root layout so its client exports navigate client-side without a `LinkComponent` prop. The pin also supplies the `PricingLadder`, which the vendor plan page renders (the navigation plan chip is its `TierChip`) from merqo's public plan catalog (PayKit stores no prices); the ladder hides the QKit-only Event Pass block, and the plan page's closing line names only the catalog's paid plans, and it shows PayKit copy (headline, Free and Pro card text and its own Free vs Pro rows) rather than the ladder's QKit defaults. Money and time render through its `Money`, `Timestamp`, `formatMoney` and `formatDateTime` (S$ amounts, dates like "7 Nov 2026", all in Singapore time). The dashboard Home, Stats and Reports pages use its `StatTile` (`card`), `DataTable`, `EmptyState`, `ElevatedCard`, `Section` and link-mode `SegmentedControl`. The dashboard also uses its `ConfirmDialog` (inquiry delete), `CopyButton` (booking ID), `downloadCsv` (earnings CSV) and `AsyncSubmitButton` (refund) rather than local copies.

The hosted pay page (`/pay/{id}`) is one compact phone-first column: the seller title and the amount lead, with a small "Paying <business name>" line below (the vendor's payee name, falling back to their inquiry-form business name), reports claim and upload failures inline instead of in toasts, shows a plain retry notice when the payment cannot be loaded, and honours a checkout's `expires_at`: a pending order past it shows "This order has expired" instead of the QR (claimed and confirmed ones are unaffected), with a live "Pay within mm:ss" countdown while it is open. Its body text is 16px at 390px so phones need no zoom. The pay link token is derived from the transaction id with the server-only `PAY_TOKEN_SECRET` (required for hosted pay links), so a repeated checkout returns the same link; changing the secret invalidates every issued link.

The generated PayNow QR carries an expiry date (sub-tag 26/04, Singapore time) and a merchant name limited to letters, digits and spaces (`MERCHANT` when none remain) so Google Pay Singapore accepts it; the vendor's display name is unchanged. See `src/lib/payments/README.md`.

The counter page (`/dashboard/counter`) polls the order status through `@merqo/ui`'s `usePolling` (every 3 seconds, paused while the tab is hidden). `globals.css` defines `--gold` and `--gold-foreground` for the shared Badge `gold` variant.

`GET /api/health` needs no sign-in or database and answers 200 with `status` and `timestamp` only, for uptime checks.

merqo's `GET /api/merqo/vendor-activity` also returns the vendor's normalized PayNow ID (`paynow`) so merqo can block repeat 30-day Pro trials.
`admin_audit`'s coverage now extends past the `/admin` console: a vendor's
own refund (`issueRefundAction`) is recorded too, merqo's own
`POST /api/merqo/vendor-provision` push-provisioning call is logged under a
`merqo_system` actor sentinel (see `src/app/api/merqo/vendor-provision/README.md`),
it's now readable via the `/admin/activity` tab (filtered and paged in the database, also by vendor;
see `src/app/admin/activity/README.md`), and the table is
append-only at the grant level (`service_role` can no longer `UPDATE`/
`DELETE` it, only `SELECT`/`INSERT`) — see `src/app/admin/README.md` and
`AGENTS.md`'s data model section for the retention policy. The
payment-lifecycle API (checkout/claim/confirm/unclaim/vendor-decision) has its own
counterpart, `payment_audit` (`src/lib/payment-audit.ts`), attributed by
`kit_slug` rather than a human `auth.users` actor — see
`src/app/api/v1/checkout/README.md`. Every v1 checkout route that takes a transaction id (status, claim, confirm, unclaim, vendor-decision, evidence) is scoped to the calling kit: another kit's id answers `404`. The same surface is also rate-limited
(`src/lib/rate-limit.ts`, ported from QKit's own DB-backed fixed-window
limiter, 60 requests/60s per `kit_slug`+IP; the `order_ref` lookup has its
own limit of 180), closing a real gap where a
leaked or misbehaving kit secret could hammer any endpoint unbounded (the
client IP comes only from proxy-set headers, so a caller cannot pick its own
rate-limit key; the public pay page and the claim route fail closed when the
limiter errors, and kit auth itself is limited per IP before any key lookup),
and every failed key check is now logged (`kit-auth.ts`), both to the
console and durably to `paykit.auth_failures` (the per-IP limit denial and
the slug-length rejection run before the key lookup and reach the console
only), with the
`kit_slug` when resolvable, never the secret — surfaced on the admin
Overview as a 24h failed-auth count alongside rate-limit pressure. The QKit-only vendor config and booking status reads validate the URL id as a UUID before the kit check, so a rejected read never logs an unvalidated id. Every
vendor also gets a per-vendor health triage (`attention`/`stuck`/`quiet`/
`new`/`healthy`, `src/lib/vendor-health.ts`) shown on `/admin/vendors` and on each vendor's `/admin/vendors/[id]` page,
gated on refund-rate anomalies and confirmed-transaction recency; the
Overview also gained a 30-day refund stat and 7d/30d trend deltas on
revenue/volume. Server-side error tracking
(`src/instrumentation.ts`, `@sentry/nextjs`) activates only when
`SENTRY_DSN` is set. `kit_api_keys.last_used_at` now tracks when a
calling kit's secret was last actually used, and
`docs/SECRET_ROTATION.md` documents the real (hard-cutover, no grace
window) rotation process. Provisioning refuses duplicate kit slugs; an existing
key changes only with the explicit `--rotate` flag. A booking's own detail page can now be printed
as a customer-facing summary (`bookings/[id]/print-booking-button.tsx`) —
a view over existing data, not a new invoice/receipt subsystem. A booking payment
that fails because payment details are not set up says so and links to them, and
a booking page whose refunds cannot be read offers no refund amount. A
cancelled or fully paid booking can have the customer's details removed on
request; amounts, payments and refunds stay.

In production, the Supabase auth cookie is scoped to `.merqo.io`
(`NEXT_PUBLIC_AUTH_COOKIE_DOMAIN`, `src/lib/supabase/`), so signing in on
one merqo kit signs you in on the rest. First-run onboarding is a "Get set up"
checklist at the top of Home (titled "Home"; on phones the bottom bar's More tab is marked current on its sheet's pages) (`src/components/onboarding-checklist.tsx`,
state from `src/lib/onboarding.ts`) instead of the old spotlight tour, which
PayKit no longer mounts. A vendor with a payment link or their own QR image has no "Preview your QR" step. A Home tile or list whose read fails says it could not load instead of showing zero or nothing (the Payments nav count and the checklist are hidden), a failed payment-config read never shows the set-up prompt or an empty form, and Home's recent payments carry the same "Refunded" / "Partly refunded" marker, with the refunded amount, as the Payments table and the booking page, on every plan. An unpaid payment of a cancelled booking reads "Booking cancelled" instead of "Awaiting payment". The transaction status badge While the dashboard is open, the Payments count and Home's waiting tile and link refresh every 30 seconds; after three failed checks in a row (or a sign-out) they show as unavailable rather than zero until a newer read succeeds.
(`src/app/dashboard/transactions/transaction-status-badge.tsx`, built
on `@merqo/ui`'s shared `StatusBadge` dot+pill shape) carries a persistent
tap-to-open hint (`@merqo/ui`'s `InfoTooltip`, `trigger="tap"`) explaining
what the "Marked paid" (`claimed`) and "Received" (`confirmed`) labels mean,
so that distinction is always available (the Payments ledger also offers a "View screenshot" dialog on rows with a stored payment proof (on phones, with Refund in one Actions cell); a row shows "Refunded" or "Partly refunded" from its `refunds` total, and a fully refunded row drops the Refund button, `src/app/dashboard/transactions/proof-dialog.tsx`) — tap, not the
component's hover default, since a native hover hint has no touch equivalent
and most vendors check this on a
phone. The landing nav's signed-in menu
is wired in the client component `src/components/landing/account-nav.tsx`,
which keeps signed-in pages from returning HTTP 500.
`@merqo/ui`'s `DashboardNav`
(v0.10.0+) is now wired with `LinkComponent={Link}`
(`src/app/dashboard/dashboard-nav.tsx`), so its nav links do a
client-side transition rather than a full page reload in the first
place. `POST /api/v1/checkout` is idempotent
on `(kit_slug, order_ref)` — a retried call returns the existing
transaction instead of creating a duplicate. A calling kit can find its own
transaction for an order with `GET /api/v1/checkout?order_ref=`, a read-only
lookup that returns the status, the owning `vendor_id` and the stored checkout
view. A checkout may carry `expires_at`, the time the calling kit gives up on
the order (migration `0023`, applied by hand); it is stored and returned, and
nothing acts on it yet. The claim, unclaim, confirm and vendor-decision routes share one pipeline (`runTransition` in `src/lib/payment-transition.ts`: auth, rate limit, id check, kit-scoped read). After a claim, unclaim or confirm commits, PayKit posts a payment-status
callback to the owning kit's `kit_api_keys.callback_url`, when one is set
(`src/lib/payment-status-callback.ts`). It is a hint that the transaction changed, sent
after the response and never awaited; the kit reads the status back with the
lookup above. A timeout, network error, 408, 429 or 5xx is retried twice, each
time with the transaction's current status, and a delivery that still fails is
recorded in `ops_events`. Checkout creation itself
goes through a pluggable `PaymentProvider` seam
(`src/lib/payments/provider.ts`) — today's only registered provider is
`direct`, wrapping the existing PayNow/pointer builder unchanged, so a
future real gateway is a `PAYKIT_PROVIDER` config value plus one new
provider implementation, not a route rewrite. `pnpm-workspace.yaml`'s
`overrides` pins several transitive dependencies (`postcss`, `undici`,
`vite`, `qs`, `sharp`, `nanoid`, `fast-uri`, `js-yaml`, `brace-expansion`)
past known-vulnerable versions Next.js itself and dev tooling still
bundle; `.claude/ci-gates.sh deps` (a fail-closed `pnpm audit` gate, any severity, prod and dev) is CI's hard gate — bump
the relevant floor here when a new advisory lands, and re-check after any
`next` upgrade in case it's safe to drop one. `next`/`eslint-config-next` versions are pinned in `package.json`; check that manifest for the current security release. `next` 16.4.6 clears GHSA-mfr8-8qww-v76h. Isolated build validation and its limitations are recorded in the audit evidence. The dashboard nav, account
menu, profile-page layout, image upload, onboarding tour, and landing nav
now delegate to the shared `@merqo/ui` package (pinned in `package.json`;
kit-family consistency; `BackButton`, `ElevatedCard`, and the landing
`Footer` joined the shared package 2026-09-16, each confirmed byte-for-byte
or structurally identical to the other kits' copies before promoting;
PayKit keeps its own wordmark, nav links, tier badge, and feedback/support
wiring as thin adapters over the shared components; `/reset-password` wraps the shared `ResetPasswordForm`, and the terms-unavailable state on `/legal/accept` uses `AuthShell`). `/legal/terms` now
renders only PayKit's own Annex schedule
(`<LegalPage doc="terms" kit="paykit" />`), not every sibling kit's —
previously every kit's `/legal/terms` page showed the full multi-kit annex
since none passed kit context. `legal/accept/actions.ts`'s recorded
`doc_sha256` hashes that same scoped content. The earnings report's
month/line tables and the admin vendors table now render via `@merqo/ui`'s
shared `DataTable` instead of a hand-rolled `<table>`/shadcn `Table` — same
columns and cell content, just the shared shell. Because `DataTable` ships
as a Client Component, a page that passes it `cell`/`getRowKey` function props
does so from a `"use client"` wrapper. Below 640px the Payments, Bookings and Inquiries tables reflow into tap-to-expand phone list rows (`src/components/list/phone-row.tsx`) by CSS alone; the tables are unchanged from 640px up. The dashboard nav's
account menu also passes `switchKits` via `@merqo/ui`'s `getSwitchKits("paykit")`
helper (qkit/loopkit/StockKit, resolved to their real `<kit>.merqo.io`
domains as of v0.14.1 — v0.14.0 had pointed at each kit's `-sg.vercel.app`
deployment host instead, a different domain from the shared-session
cookie's `.merqo.io` scope) so a signed-in vendor can jump to another
kit's dashboard via the shared SSO cookie — see `src/app/dashboard/README.md`. The admin console's
Every `/dashboard`
route shares one layout-level content-width container (`mx-auto w-full
max-w-7xl` in `src/app/dashboard/layout.tsx`, matching QKit's canonical
dashboard width) instead of each page setting its own, inconsistent width
— pages pick one of two widths through `@merqo/ui`'s `PageContainer`
(`full` for data and list pages, `form` for settings and single-record
pages), the same width as their `loading.tsx`, and carry no `max-w-*` class
of their own; `src/app/dashboard/page-width.test.ts` fails if one comes back. Dark mode (`globals.css`'s
`.dark` block) is now actually reachable: `src/app/layout.tsx` wraps the
app in `next-themes`' `ThemeProvider`, which `@merqo/ui`'s always-on
account-menu Light/Dark/System control drives. Reports bucket payments by Singapore date, and report, chart and Home totals are net of recorded refunds. See `CHANGELOG.md` for the
latest changes, including a fix restoring card/background contrast in
both modes after the Banknote Engrave rebrand had accidentally collapsed
them to the same color, two follow-ups that widened the gap further
(light mode, then dark mode again) after each pass still read as too
subtle at a glance, and security bumps of `next` to `16.3.4`,
`browserslist` to `4.28.9`, and `vitest` to `4.1.11`.

`getVendorSession` (`@/lib/vendor-session`) — PayKit's single vendor-gate
entry point — also redirects a signed-in vendor with a stale terms/privacy
acceptance to `/legal/accept` before any dashboard page renders. PayKit
owns no acceptance record itself; merqo does. Legal-gate cache write
failures are logged and ignored, so they never gate an accepted vendor
(`src/app/legal/README.md`,
`@merqo/ui` bumped to v0.25.0). `TermsAcceptanceCheckbox` no longer
collects a typed legal name — just the agree checkbox — since a plain
ToS/Privacy clickwrap doesn't need a signatory name for evidentiary
strength beyond the existing acceptance record. `/about` is a public
"Why Merqo" page rendering `@merqo/ui`'s shared `AboutMerqo` content,
linked from the landing `Nav` and footer. `/faq` is a public page built on
`@merqo/ui`'s `FaqPage` (v0.50.0): nine rows in three groups, no contact line,
schema.org JSON-LD, linked from the landing `Nav`. The copy says paykit is in
build and names no plans or prices.

The page chrome matches the other merqo kits. `src/components/site-footer.tsx`
wraps `@merqo/ui`'s `Footer` with `layout="compact"` (one row on desktop, the
"a Merqo kit" tagline, "© 2026 Merqo", and a `/faq` link, plus a `Vendor sign in →`
link on the landing page and `/about`, without it in the dashboard), and the dashboard shell keeps
that footer at the bottom of a short page. Every page sets its own tab title
through the root layout's `%s | Paykit` template, and an unknown route gets a
branded `not-found.tsx` beside the existing error boundary. The plan page
compares Free and Pro with the shared `PlanComparisonTable`, with no price.

A signed-out visit to any `/dashboard` page goes to `/login?next=<that page>` and returns there after sign-in; a password-reset page opened without a valid link says the link has expired. Sign-in (`/login`, built on the shared `AuthShell` and `LoginForm`) supports email+password (with a "Check your email"
confirmation state and a real forgot-password flow) and Google OAuth. On sign-up, a weak password shows the rule that failed (from Supabase's reasons) and a tap "Password requirements" hint sits above the form. When Supabase has sign-ups disabled (`signup_disabled`), the form says new sign-ups are closed. A reset email lands on `/reset-password`, where the vendor chooses a new password (same weak-password feedback and hint); links sent through `/auth/confirm` still land on `/dashboard/profile` until its recovery path is repointed. Once
signed in, a vendor's plan comes from merqo, which owns pricing and pushes
each vendor's entitlement to `POST /api/merqo/entitlement`; paykit caches it
in `paykit.vendor_entitlements` and gates Pro features on the cache (paid and
unexpired, or an event pass running). The dashboard's Plan page shows the
current plan, links to the Merqo account (`/dashboard`, where each kit's plan card lives) and, for Free, lists what paid plans add. The dashboard home shows the SGD amount waiting to be confirmed, today's and this month's confirmed amounts, and the five most recent payments. Its amount tiles are the shared `StatTile` (`card`), not the deprecated `StatCard`. A Merqo-team-only admin console
(`/admin`, gated by an `admins` allow-list) shows platform-wide stats (the Vendors tile carries the Free and Pro split) and a
read-only vendor list with a status filter, a page per vendor and a per-vendor activity filter, on the shared `@merqo/ui` admin templates. Free sees the last 30 days of payments (search, status and date filters and
pagination on the payments list are Pro; Free sees a note counting
the older payments it hides, though a claimed payment still waiting for the vendor to confirm stays listed however old it is; the window is enforced in the database by migration `0035`, not only in the page) and
today and yesterday totals; weekly and monthly revenue, earnings, CSV export, automatic confirmation and refund tracking need a paid plan. `/api/merqo/vendor-status` (merqo hub's own vendor-active/plan
lookup) paginates the Supabase admin-users API properly, via the same
`listAllUsers` helper the admin console uses — it no longer silently
truncates at the first 1000 auth users. `/api/merqo/metrics` now exists too
— merqo hub's cross-kit health/revenue dashboard already polled it the same
as qkit's and loopkit's, but paykit had no implementation, so it silently
never showed up there. `/api/merqo/vendor-activity` (merqo hub's
per-vendor `/admin/vendors/[email]` detail card) resolves one vendor's
plan, triage status (reusing `src/lib/vendor-health.ts`'s existing
`attention`/`stuck`/`quiet`/`new`/`healthy` vocabulary), and trailing-30d
transaction/volume/refund-rate metrics by email — same bearer secret and
email-lookup convention as `vendor-status`. `/api/merqo/vendor-metrics`
gives the hub vendor dashboard tile the same vendor's collected money, net of
refunds, and payments waiting to be confirmed. The same response carries an
optional `overview` for the hub's overview page (sales, refunds, what needs
doing, upcoming events and whether payments are set up), left out when a read
fails or is too slow. The landing footer matches qkit's exactly (compact single-row
wordmark/tagline/copyright/FAQ/sign-in link, no CTA band above it), and the
landing page's `BackToTop` button matches the cross-kit landing-page
parity pass.

Event-cart vendors (weddings, private events) can now take a deposit now
and bill the balance closer to the event instead of one-shot checkout —
`/dashboard/bookings` (`src/app/dashboard/bookings/README.md`). The
booking detail page shows the booking's own ID with a one-click copy
button — the one value a vendor needs to paste into qkit's booth
settings to link the two, previously only readable from the URL bar. The list
has search and a status filter (Zod-validated URL params) with 20-per-page
paging, and booking detail shows tel and WhatsApp links for the customer. A booking
links up to two `transactions` rows (deposit, then later balance) by id;
a Postgres trigger (`sync_booking_status()`,
`supabase/migrations/0010_paykit_bookings.sql`) keeps `bookings.status`
correct off those transactions' own `confirmed` state regardless of which
path confirmed them — the dashboard or the bearer-secret
`/api/v1/checkout/{id}/confirm` API another kit's flow calls. Reminders
are a dashboard-only "balance due soon/overdue" badge this round — this
repo has no cron or push-notification infrastructure, so it's computed at
render time (`src/lib/booking-status.ts`), not a push. The checkout-
creation logic `POST /api/v1/checkout` used is now shared, via
`src/lib/checkout.ts`, with the booking actions that create a deposit/
balance checkout directly from the dashboard instead of round-tripping
through HTTP. A booking can be rescheduled (dates change, no new status —
a deposit already paid stays counted) or cancelled with an optional refund
against its one unambiguously confirmed transaction, reusing the existing
Pro-gated `refunds` ledger rather than a second mechanism. Creating a
booking or its balance checkout now logs to the admin audit trail too,
closing the last two real gaps in that coverage. An accrual-aware
earnings report (`/dashboard/reports?tab=earnings`, paid plans) —
revenue by month and by booking, tagged by event date rather than
claim/confirm date, CSV export — rounds out the event-cart bookings
feature set. A calling kit whose own vendor already knows their booking's
id (they created it here) can read its live status read-only via
`GET /api/v1/bookings/{booking_id}` — bearer-secret authenticated, same
trust model as every other `/api/v1/*` route — see
`src/app/api/v1/bookings/[booking_id]/README.md`.

`@merqo/ui` bumped to v0.27.0 (2026-09-15), which adds `DashboardTours` — a
route-matched multi-tour router for kits with more than one dashboard-page
tour (qkit's first consumer); purely additive, this kit's own `DashboardTour`
usage is unchanged.

`@merqo/ui` bumped to v0.29.3 (2026-09-16) — a radix-ui lockfile re-resolve
(v0.29.2's caret-range fix alone didn't move a sticky lockfile); no
consumer-facing change.

Client components exported by `@merqo/ui` require serializable props from a Server
Component — never a function, and
never a component reference such as `LinkComponent={Link}`. Both forms
crash at render with `Functions cannot be passed directly to Client
Components`, and because the crash happens at request time on a dynamic
route, `next build` does not catch it. The fix is one of two shapes: drop
the optional prop and let the component's own fallback render (this is
what `/dashboard/plan` and `/dashboard/profile` did before the shared
page header replaced their `BackButton`), or move the props into a `"use client"` wrapper that owns them
(`reports/earnings/earnings-tables.tsx` for `DataTable`'s `cell`/
`getRowKey`).
The full incident writeup lives in qkit at
`docs/meta/2026-09-18-social-links-backbutton-rsc-crash-aar.md`, and
`../merqo-ui/docs/usage-matrix.md` records which kit uses which export.

The booking detail page's deposit/balance QR codes render through
`@merqo/ui`'s shared `qrSvg`, generated server-side and passed down as a
plain markup string, so `react-qr-code` no longer ships to the browser on
that route. `react-qr-code` remains a dependency for
`dashboard/config/payment-config-form.tsx`, whose preview payload is
derived live from form state — `qrSvg` is async and server-only, so the
two are complements rather than replacements.

`@merqo/ui` bumped to v0.32.0 (2026-09-22). The payment config form's QR
image now uploads only when the vendor clicks Save (`deferUpload` +
`commitPendingImages`), so abandoning the form leaves nothing in storage; a
failed save deletes what it uploaded. Profile icons still upload on pick,
because picking one is the save.

Replacing or clearing a pointer config's QR image now deletes the old image
from storage (`removeReplacedQrImage` in `src/lib/qr-image-cleanup.ts`), from
both the dashboard config form and the kit config API. The image may have been
uploaded from paykit (`vendor-images`) or from qkit's booth form
(`booth-images`); both are checked, and only objects in the vendor's own
folder are ever deleted.

The payment setup page (`/dashboard/config`) accepts `return_to`, the page in
another Merqo app to go back to. After a save it shows a "Go back"
link to that address, and only when the address is https on `merqo.io` or a
subdomain of it (`familyReturnUrl` in `src/lib/return-to.ts`). This is what
lets a calling kit send a vendor here to enter payment details instead of
keeping a payment form of its own.

`@merqo/ui` bumped to v0.34.1 (2026-10-16), which fixes `BackButton`: without
a `LinkComponent` it dropped its button styling, so "Dashboard" on the plan
and profile pages showed the arrow stacked above the label.

`@merqo/ui` bumped to v0.31.4 (2026-09-22), for its new
`storagePathFromPublicUrl`. Replacing or removing a profile icon now deletes the
old image from storage (`removeReplacedAvatar` in
`src/lib/image-upload-adapter.ts`); before this, every avatar change orphaned one
file, because `ImageUploader` names each upload randomly.

`@merqo/ui` bumped to v0.31.3 (2026-09-22), which stops `resizeToWebp`
mislabelling a PNG as WebP on browsers that cannot encode WebP (it now falls
back to JPEG, so those uploads are no longer oversized). Before that, v0.31.2
(2026-09-19). v0.31.0 replaced the
package-wide `"use client"` banner with per-module directives, so a
plain-data export is a real value inside a Server Component rather than an
opaque client-reference stub — the root cause of the 2026-09-18 RSC
crashes. It also promoted four modules PayKit had its own copy of:
`safeRedirectPath`, `resizeToWebp`, `BackToTop` and `GoogleMark`. The
bookings and transactions tables joined the earnings and admin-vendors
tables on the shared `DataTable`, and the social-link inputs now use the
shared `SocialLinksFields` — PayKit had kept plain lucide glyphs to avoid
the `@icons-pack/react-simple-icons` dependency, but the shared package
carries it, so those fields now show real brand marks like every other
repo. v0.31.1 fixes a latent `resizeToWebp` bug where a dotless filename
yielded the whole name as its extension. Which repo uses which shared
export is tracked in `../merqo-ui/docs/usage-matrix.md`.

Releases follow SemVer: the release PR moves the `## [Unreleased]` entries in `CHANGELOG.md` under a dated version heading and bumps `package.json` to match, with a minor bump when an API endpoint is removed. The 0.13.0 release (2026-12-04) is the first to carry the 16px hosted pay page text.

See `AGENTS.md` for stack, commands, rules, and a summary of the AI
harness (the file layout, data model, full harness reference and
templateCentral adoption log live in `docs/FILE-LAYOUT.md`,
`docs/DATA-MODEL.md` and `docs/meta/`); `CHANGELOG.md`
for what's shipped since the MVP (test-only fixes are listed under Fixed), including the "Name | Tagline" Title Case
browser-tab title convention shared across every merqo kit. Folder-level `README.md`s (`src/lib/`,
`src/components/`, and their subfolders) cover what each module does and
how it's wired together. See
`docs/superpowers/specs/2026-07-15-paykit-mvp-design.md` for the original
approved design and `docs/superpowers/plans/2026-07-15-paykit-mvp.md` for
its implementation plan — later work has its own dated specs/plans under
the same `docs/superpowers/` folders. The mobile-first shell, navigation and
first-run onboarding design is `docs/superpowers/specs/2026-11-27-p1-shell-design.md`;
its desktop baseline screenshots sit in `docs/superpowers/specs/assets/p1-shell/`.

Source lives in the `merqo-io` GitHub organization (`github.com/merqo-io/paykit`); `@merqo/ui` installs from `github:merqo-io/merqo-ui`.

`e2e/` holds the Playwright public smoke, auth-guard and signed-in render specs, run with `pnpm test:e2e` (see its own README); the signed-in spec also checks the gap under page headings. `test/client-boundary.test.ts` fails the unit suite when a Server Component passes a function into a client `@merqo/ui` component, which would crash the page at request time. Keep every Markdown file valid UTF-8: the docs tooling reads them as UTF-8.

The `staging-sync` workflow pushes to `staging` with the `merqo-staging-sync` GitHub App token.

Vercel builds from git only for `main` and `staging` (`git.deploymentEnabled` in `vercel.json`), so PRs get no automatic preview and the Hobby daily deployment cap lasts. Merging into `staging` deploys paykit-staging.merqo.io; use the `vercel` CLI for an ad-hoc preview. See `docs/DEPLOY.md`.

## October 2026 audit status

Booking deposit checkout failures now preserve the booking and expose a vendor-scoped retry action. Migration0016 adds atomic, validated deposit linking and confirmation reconciliation. It is prepared but not applied; see [the audit evidence](docs/paykit-audit-2026-10-08.md) for verification and remaining findings.

Once Telegram is connected, the Profile page can send a test message to check that alerts arrive.

The shared UI dependency is pinned to immutable commit 381d6f945b9ad84a2472f44a439d86cfd3e686ec, tagged `v0.93.0`, whose `Card` is flat and whose keyboard focus rings are 2px in the full `ring` colour. It includes `v0.92.0`, whose `VendorTelegramSection` shows Connected in its header and its buttons in a footer beside a red outline Disconnect. It includes `v0.91.0`, whose `VendorTelegramSection` (the Profile page's Telegram alerts) looks like the other profile cards and connects in a pop-up dialog. It carries the reviewed upload lifecycle, storage URL validation and safe money parsing fixes. Since `v0.32.1`, `Section` title tooltips and default-mode `InfoTooltip`s open on a tap as well as on hover and keyboard focus. Since `v0.32.2` every info icon also takes taps through a 44px touch area on touch devices. Since `v0.32.3` a long tooltip wraps inside the viewport. Since `v0.34.2` signing out from the account menu, whose `signOutAction` ends in `redirect("/login")`, no longer flashes "NEXT_REDIRECT" under the Sign out item. pnpm 11.10 permits preparation only for that exact locked source URL; update the dependency and its build allowlist together, leaving no entry for an older commit. Scripts under `scripts/` keep LF endings on every platform (`.gitattributes`), because Vitest cannot load a shebang script checked out with CRLF. `*.sh` files keep LF too, so `scripts/staging-migrate.sh` runs in its Linux container from a Windows checkout.

Component consolidation is documented in [the cleanup spec](docs/meta/2026-10-10-component-reuse-spec.md). Shared presentation components retain payment configuration boundaries and monetary input validation.

The AI harness follows Protostar 9.0.2: hook commands are anchored on the project directory, and the guard against committing to `main` reads the branch of the directory a command runs in. `docs/meta/templatecentral-adoption-log.md` lists what was adopted.

Payment screenshots belong to the transaction. A calling kit may attach the customer's screenshot to `POST /api/v1/checkout/{id}/claim` as a `multipart/form-data` `proof` file; PayKit keeps it in the private `paykit-payment-proofs` bucket with one `payment_evidence` row (migration `0022`, applied by hand). `GET /api/v1/checkout/{id}/evidence` returns a 300-second link to it plus two hints, `duplicate_of` and `amount_match`. The amount is read out of the screenshot on the server with Tesseract (`src/lib/proof-ocr.ts`, language data in `ocr-data/`), after the claim has answered, and only for vendors on Pro or an Event Pass (Free vendors get no amount hint). Neither hint ever changes a transaction's status. `ocr-data/` and the `outputFileTracingIncludes` entry in `next.config.ts` must stay together: without the entry the amount check fails silently on Vercel. See `src/app/api/v1/checkout/[id]/evidence/README.md` and the `payment_evidence` entry in `AGENTS.md`'s data model section.

The customer can pay on a page PayKit hosts. A calling kit passes `return_url` and `title` (and optionally a readable `payment_reference` for the PayNow bill number) to `POST /api/v1/checkout` and sends the customer to the `pay_url` it answers. `/pay/{transaction_id}?k=<token>` is one of PayKit's two public, unauthenticated pages: the random token in the link is the whole authorization (PayKit keeps only its sha256), `return_url` must be on the kit's registered `kit_api_keys.return_origin`, and the page takes the screenshot and the claim through the same `claimTransaction` as the claim endpoint before sending the customer back. Migration `0024` (applied by hand) adds the columns. See `src/app/pay/[id]/README.md`.

A booking's deposit and balance use the same page, with no return address and the title "Booking deposit" or "Booking balance": the vendor copies the link from the booking page and sends it to the customer. When the customer reports the payment there, the vendor gets a Telegram alert, if Telegram is linked, to check the bank before confirming. An unpaid payment of a cancelled booking shows "do not pay" there instead of the code. A booking is paid long after its checkout, so its PayNow QR is shown, here and on the booking page, with the expiry date of a checkout made now; the stored payload is unchanged, and so are other kits' QRs.

## Changing payment details

Changing saved payment details needs a sign-in from the last 15 minutes. The database enforces it, keeps a masked, append-only history, and the vendor is told: a Telegram alert, a 7-day notice on Home and the history on Payment setup. The first set-up is not gated. A vendor cannot delete their payment config, and a payment QR image in use cannot be overwritten. Migration `0036`; details in `docs/DATA-MODEL.md`.

## Booking inquiries

An event vendor can take inquiries before there is a booking. On Bookings they set up an inquiry form (business name, an optional link to their own booking terms with a version) and share its public link, `/inquire/{public_id}`, PayKit's second public page. A client sends their name, phone, an optional event date and a message, ticks the vendor's terms when the vendor set some (PayKit records the url, version and time), and sees the PDPA collection notice. There is no marketing consent box. The form shows the terms link without the version number; PayKit still records the version. A honeypot field, a 3 second fill-time check and per-address and per-form rate limits keep bots out. The vendor gets a Telegram alert through merqo's shared vendor bot, works the inquiry from the Inquiries table and converts it into a normal booking. Migration `0025` (applied by hand) adds the tables. Design: `docs/superpowers/specs/2026-10-23-booking-inquiries-design.md`; code: `src/app/inquire/`, `src/app/dashboard/bookings/`. Booking forms and dialogs share `bookings/field.tsx` for labels, S$ money inputs and inline errors.

## Security headers and MFA

`cross-spawn` is pinned to 7.1.2 via `pnpm-workspace.yaml` overrides (GHSA-ghv9-86vm-4v8m).

`src/proxy.ts` sets the CSP (nonce on per-request routes) and `X-Robots-Tag` off production. `src/proxy.test.ts` pins the nonce on the `/auth/*` routes. The admin area requires TOTP MFA; see `src/app/mfa/README.md` and `docs/security/`. The MFA form and the wordmark are thin adapters over the shared `MfaForm` and `Wordmark` from `@merqo/ui`.

Retention: migration 0031 nulls `auth_failures.ip` after 30 days through a daily `pg_cron` job (`purge_auth_failure_ips()`); the failure rows themselves are kept. Migration 0032 queues a payment screenshot's storage path when its `payment_evidence` row is deleted, and the daily Vercel Cron route `/api/cron/proof-storage-drain` (`CRON_SECRET`) removes the object, skipping any path a live evidence row still uses, and answers 500 when work is left behind. Migration 0033 grants the service role `select` on `rate_limits` (0001's blanket grant predates the table) so the /admin overview can read rate-limit pressure; writes stay behind `check_rate_limit`. Migration 0038 deletes inquiries that never became a booking 12 months after they were sent, through a daily `pg_cron` job (`purge_unbooked_inquiries()`).

## Database indexes

Every foreign key column is indexed (migration `0027`, applied by hand), which the Supabase advisor checks. `supabase/tests/db-hygiene.test.sql` guards the indexes and RLS on every table.

## UI primitives

Every UI primitive, including `RadioGroup`, comes from `@merqo/ui/primitives`; there is no local `src/components/ui/`.

The loading skeletons `StatTileSkeleton` and `ListSkeleton`, and the dollar-to-cents parser that `src/lib/money.ts` wraps, also come from `@merqo/ui`, so the kits share one copy of each.

## Timestamps

Timestamps are shown through `formatSgtDate` and `formatSgtDateTime` in `src/lib/utils.ts`, pinned to Asia/Singapore so server-rendered and client output match and hydration does not mismatch.

## Lint

`eslint.config.mjs` consumes the shared `@merqo/ui/eslint` preset (comment and directive hygiene, size and complexity limits, no colour literals or em dashes in `src`). `eslint.config.test.ts` asserts the key rules stay at `error`. Colour literals are allowed only in `src/lib/brand-mark.ts` and `src/app/global-error.tsx`. `src/lib/types.ts` re-exports the domain types in `src/lib/db-types/`; those hand-maintained `*.ts` files are updated by hand after each migration. The mutation gate skips type-only `src/lib/db-types/`. The `/supabase-migrate` skill applies migrations but never touches types.

The `/admin` pages use the shared `@merqo/ui` admin frame and page templates,
checked by `checkAdminContract` and the `merqoAdminAccess` lint rule
(`src/app/admin/README.md`).

`package.json` no longer lists `clsx`, `tailwind-merge` or `class-variance-authority`; class composition comes from `@merqo/ui/primitives`. It also drops the unused `@eslint/eslintrc` and `@tailwindcss/typography` dev dependencies.

## Dead-code check

`knip.json` configures `pnpm dlx knip@6.44.2 --no-progress` (knip is not a dependency). It ignores `.claude/**` and keeps the exported HTTP-contract types in `api-schemas.ts`, `metrics.ts` and `merqo-entitlement-contract.ts`. Results and leftovers: `docs/meta/2026-10-24-fresh-eyes-sweep.md`.

## Public pages and the legal gate

The pay and inquiry pages give every dead end a plain next step. When merqo gives no definitive answer (timeout, network error, non-2xx or malformed body), a vendor whose cached acceptance says current and is under 24 hours old is let in. A failed terms check with no such cached row blocks the vendor, and `/legal/accept?reason=unavailable` says the check failed instead of claiming the terms changed. The status read that tells the two apart opts out of Next's fetch memoization, so it sees the row the shared check just wrote.

The ledger and bookings lists share one failed-read card, one link-based pager and one filter select class from `src/components/list/`.

A deep link into the vendor dashboard survives the login and legal gates: every dashboard page passes its own path and query to `getVendorSession` as `returnTo`, and a stale terms acceptance goes to `/legal/accept?next=...`.

The `/admin` pages are tested over an in-memory database (`test/fake-admin-db.ts`) in `src/app/admin/admin-pages.dom.test.tsx`.

The landing phone mockups use rem font sizes, so the dashboard text-size adjuster scales them like the rest of the page.

The bookings list, inquiries and their detail pages use the shared `@merqo/ui` `Section`, `ElevatedCard` and `EmptyState` (see `CHANGELOG.md`).

The payments table, payment setup, plan and admin pages use more shared `@merqo/ui` components (stat tiles, sections, cards, data tables); see `CHANGELOG.md`.

AGENTS.md and DESIGN.md follow the same convention: kit names in PascalCase (QKit, PayKit, PrintKit), merqo in lowercase; code, paths and identifiers keep their literal form.
