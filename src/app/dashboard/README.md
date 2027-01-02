# dashboard

The authenticated vendor area for payment setup, transactions, bookings,
reports, plan display and account settings.

## Shell

`layout.tsx` obtains the vendor session, shared profile and plan, then composes
`dashboard-nav.tsx`. The navigation adapter owns
PayKit's routes, brand and tier display (labels from `tierLabel`), and adapts feedback/support results to
the shared account menu's rejecting-promise contract. Below 1024px the vendor
navigates with a fixed bottom tab bar (Home, Payments with a badge counting
payments waiting to confirm, Bookings, Reports, More); `layout.tsx` reads that
count and mounts the bar, so it and the header do not re-render on navigation.
`DashboardNav` passes `mobileNav="none"` to the shared header (no burger) and no
inline links: the tab bar below `lg` and the left rail (`DashboardRail`) from
`lg` carry the destinations. More holds Payment setup, Profile, Plan, a Setup
guide row (reopens the Home checklist, then goes Home) and the legal links (the
footer is hidden below `lg`); Help,
Feedback, Switch products and Sign out stay in the account menu. All of it comes
from `src/lib/nav.ts`. `main` has bottom padding that clears the tab bar and the
safe-area inset.

The wordmark link shows a full-strength 2px focus ring, offset from the
wordmark.

During a festival run `layout.tsx` hangs `FestiveStrip` under the header,
`dashboard-nav.tsx` hangs `FestiveMotif` beside the wordmark and turns on
`festiveSwitch` (a per-device Subtle, Colour or Off row in the account menu),
and `FestiveBackdrop` paints the empty space at the end of `main` and, when they
are wide, the side margins up to the top of `main`. From `lg` it is clipped so it
never passes behind the side rail, and fades out left of the rail. The layout passes one server
instant as `now`, so the server HTML already holds them; `main` is a flex column
for the pattern and a block again in print. The counter screen
(`/dashboard/counter/*`) stays plain because customers read it: the decorations
check the path on the client, since the layout does not re-render on
navigation.

The navigation wrapper uses `contents print:hidden` so it does not constrain the
shared sticky header. One layout-level `main` owns the outer content width;
pages may use narrower inner containers. Links come from the root `AppLinks`
provider (client-side navigation). Function props cannot be passed
from a Server Component directly to a shared Client Component.

The shell is a `flex min-h-screen flex-col` column: `main` is `flex-1`, so
the family footer (`SiteFooter` without the sign-in link) sits at the bottom
of a short page instead of mid-screen. The footer is wrapped in
`contents print:hidden`, like the navigation, so a printed booking or report
leaves it out.

`loading.tsx` (shared `StatTileSkeleton` and `ListSkeleton`) covers page loading inside this shell with a title, two stat tiles and five list rows at `PageContainer`'s full width; form-width routes (profile, config, plan, booking and inquiry detail, confirm search and detail, counter detail) have their own `loading.tsx` using `FormLoading`; Home's setup state is form width but shares the full-width skeleton. Start of today and of the month on Home come from the shared `startOfSgDay`. `error.tsx` (shared `ErrorPage` from `@merqo/ui`, titled "This page didn't load") offers retry
for page render/data failures; it offers "Try again" and a "Back to dashboard" link; it cannot catch its own segment's layout errors.

## Live waiting count

`waiting-provider.tsx` holds the one poller for payments waiting to be
confirmed, mounted by `layout.tsx` around the rail, tab bar and pages. It asks
`GET /api/dashboard/waiting` every 30 seconds (through `usePolling`). The rail
and tab bar (`live-nav.tsx`) and Home's tile and link (`waiting-home.tsx`) read
from it, and it announces a rise once to screen readers. Server renders and
polls carry a `readAt` taken before their read, and the newer one wins
(`waiting-reading.ts`); `request-read-at.ts` gives the layout and Home the same
instant within one render. A count of null is unknown, never zero: after three
failed polls in a row, or a 401 (which stops polling), the badge is hidden and
the tile says it could not load. A later successful poll, or a server render
taken after the loss, restores the value and, after a 401, resumes polling; an
older render does not. An amount is shown only with the count it was
read with.

## Routes

- `page.tsx` is a status hub: payment method (or "Not set"), the SGD amount
  and count of payments waiting to be confirmed (as `StatTile` captions; the link goes to `/dashboard/transactions?status=claimed` when something is waiting) and this
  month's confirmed amount (net of refunds) and payment count; a vendor with no setup sees only the setup prompt. Usage does not impose a volume
  cap. It also shows a Confirmed today card (Singapore day) and the five most recent payments (each opens the ledger, filtered to its reference on paid plans) with a "View all payments" link.
  An unpaid payment of a cancelled booking reads "Booking cancelled" there.
- `config/` saves PayNow or a payment link/QR image. Deferred uploads commit on
  Save.
- `transactions/` lists vendor transactions and Pro-gated refund bookkeeping.
- `bookings/` manages deposit/balance checkouts, recoverable deposit setup,
  cancellation, rescheduling and printing. Due reminders are dashboard badges.
- `reports/` is the Reports page: an Overview tab (revenue chart from `stats/`)
  and an Earnings tab (yearly event-date revenue record and escaped CSV), both
  free. The old `stats/` and `reports/earnings/` URLs redirect to the matching tab.
- `confirm/` is where a vendor accepts or declines a payment (Free). `/dashboard/confirm?kit=<slug>&order_ref=<ref>` finds the vendor's own transaction and redirects to `/dashboard/confirm/<transactionId>`; with no query it shows a lookup form. Both take an optional `return_to`.
- `counter/` shows `/dashboard/counter/<transactionId>`: a full-width PayNow QR with the amount, live status and a "Mark paid" button for walk-up orders.
- `plan/` shows the current plan and points to the merqo account; merqo owns pricing.
- `profile/` saves shared stall name/social links and Supabase account metadata.
- The account menu lists "Text size · 100%" under a "Preferences" label; it opens a preset submenu (75% to 200%, `textSizeKey="paykit:scale:dashboard"`), saved per browser.
- `layout.tsx` labels the account menu with `accountLabel(user, stall_name)` from `@merqo/ui`: the stall name, else the auth name, else the email local part.

`page.tsx` (Home, titled "Home") renders the "Get set up" checklist above the summary, from
`lib/onboarding.ts`: step 1 is a payment config row, step 2 (PayNow configs
only, since a payment link or QR image has nothing to preview) is
`vendor_prefs.qr_previewed_at`, step 3 is any `confirmed` transaction, checked
through `hasConfirmedTransaction` (service role) because RLS hides a Free vendor's
history older than 30 days.
The three tiles come from `claimedTxSummary` and `confirmedTotals` (one read
for both confirmed tiles); a failed read shows "Could not load" on its tiles,
and `dashboard-nav.tsx` shows no Payments count rather than zero. Recent
payments show `RefundedNote` under the status, and say when they or the refunds
could not load. A failed payment-config read is not treated as "no setup": the
totals and payments stay, only the Payment method section says it could not
load. The checklist is hidden when the config, preferences or
confirmed-payment read fails.
`onboarding-actions.ts` holds the writes: `dismissOnboarding`, `reopenOnboarding`
(for a later "Setup guide" entry) and `markQrPreviewed` (called by the payment
setup form when the live QR preview first renders). All are best-effort and
RLS-scoped; a failed write can lose a stamp, so none of this is authorization.
Home never writes `tour_seen_at`; it only marks vendors who saw the retired tour.

## Verification

Layout tests cover the sticky wrapper and single header. Navigation tests cover
route links, feedback/support adaptation, sign-out and product switching.
Overview tests cover payment summary, usage, nudge and checklist visibility branches.
Each feature folder documents its own boundary and behavior coverage.

## Parent

[app](../README.md)

The dashboard navigation uses the existing local `Wordmark`, preserving its typography and link destination.

Page chrome here (PageHeader) comes from `@merqo/ui`; PayKit keeps no local copy.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

The merqo base URL and the `ActionResult` shape come from `@merqo/ui/kit-api`; `useAsyncAction` comes from `@merqo/ui`.

The hub tiles show amounts through `@merqo/ui` `formatMoney` ("S$4.50").

Signed-out and stale-terms vendors come back here after sign-in or terms acceptance: the page passes its own path and query to `getVendorSession` as `returnTo`. The layout does the same with the path the proxy put in the `x-paykit-request-path` header (checked by `safeNextPath`), since its terms gate runs before the page does.

## Dashboard UI patterns

Use the shared `@merqo/ui` component for each job instead of hand-rolling markup:

- Header/nav: `DashboardNav` (wrapped in `dashboard-nav.tsx`); page titles via `PageHeader`.
- Stat tiles: `StatTile` with `card` (`StatCard` is deprecated).
- Tables and lists: `DataTable` with `columns`, `getRowKey` and an `emptyState`.
- Empty states: `EmptyState` (title plus one next-step sentence).
- Grouped content: `Section`; a standalone panel is an `ElevatedCard`.
- View switches (tabs, filters): `SegmentedControl`, in link mode with `next/link` when each view is its own URL (from a Client Component, see Gotchas).
- Buttons and other primitives: `@merqo/ui/primitives`.

Gotchas:

- `DataTable`'s `caption` is screen-reader only; do not repeat the `Section` title in it, or the heading is announced twice. Rely on the `Section` title.
- `DataTable` has no row-level link, so make one cell's link a 44px target (`inline-flex min-h-11 items-center`) and hide low-value columns on phones with a column `className` of `hidden sm:table-cell`.
- `SegmentedControl` link mode needs `LinkComponent={Link}` (from `next/link`) for client-side navigation, and `selected` on the active option sets `aria-current="page"`. The file doing this must be a Client Component (`"use client"`): `SegmentedControl` is one, and React cannot pass a function such as `Link` to it from a Server Component, so the page crashes at request time.
- `ElevatedCard` has no padding of its own; add `p-6` (or similar) on the card.
- `@merqo/ui` has no bottom tab bar, More sheet or side rail export. Its `DashboardNav` only offers `mobileNav="menu" | "none"` (a burger menu), so the phone tab bar and desktop rail stay local in `src/components/nav`.

`payout-change-notice.tsx` shows on Home for 7 days after a change to saved payment details (not the first set-up), links to Payment setup, and says so when the history read fails.
