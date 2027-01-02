# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Move the shared `@merqo/ui` package to 0.93.0. Cards are flat, with a border and no shadow. Keyboard focus shows a solid 2px ring in the brand colour on the dashboard, the landing page and the pay page, where it was a faint grey one.
- Move the shared `@merqo/ui` package to 0.92.0. The Telegram alerts card shows Connected at the top right, keeps its buttons in a footer below a divider, shows Disconnect as a red outline button, and fills the width with the buttons on a phone.
- Move the shared `@merqo/ui` package to 0.91.0. The Profile page's Telegram alerts card now looks like the other profile cards, with its status and buttons at the bottom, and connecting opens in a pop-up that offers a new code when one expires.
- The staff `/admin` pages use the wide shared layout. The Overview lists vendors that need attention with the reason, shows the key numbers with their time periods and changes in words, and links each status count to the filtered vendor list. The vendor list adds confirmed payments and refunds in the last 30 days and the last confirmed payment. `@merqo/ui` moves to 0.89.0 (merqo-ui commit 93b4f1a).

### Added

- A kit can relay its vendor's Accept or Decline with `POST /api/v1/checkout/{id}/vendor-decision`, so the vendor can decide without opening PayKit. A decline made this way shows on the customer's pay page as the seller's.
- The evidence response has `accept_warning`: the reason the confirm page gives before accepting a payment that looks unproven, or null.
- `GET /api/health` answers 200 with a status and timestamp for uptime monitors and the CI smoke check.
- The Profile page's Telegram alerts card has a "Send test" button once connected, so you can check that alerts reach your phone. It can be used five times an hour.
- Profile has a Telegram alerts card: connect with a QR code or link, check the connection and disconnect. It is the one connection all merqo kits share.
- Inquiries that don't become a booking are deleted 12 months after they were sent, and the inquiry inbox says so. Migration `0038` must be applied by hand, and not to production before privacy version 2026-12-24 is live.
- The staff `/admin` portal follows the shared admin standard: the same Overview, Vendors and Activity as the other kits, a new page per vendor, a status filter and a per-vendor activity filter. It stays read-only. Audit rows no longer show reasons or other typed text, only amounts, dates and flags.
- An unpaid booking deposit or balance has a hosted pay link: "Copy payment link" on the booking page. The customer pays on `/pay` and reports it with a screenshot. A payment made before this has "Create payment link". Once a booking is cancelled, the link of an unpaid payment says not to pay and takes no claim, and the confirm page labels it "Booking cancelled". A booking's PayNow QR is shown with a current expiry date, so a bank app does not refuse it days later. The pay page's not-found and retry messages ask the seller for a new link or QR.

- Payment setup shows when your payment details last changed and the recent changes (masked). Home shows a notice for 7 days after a change, and you get a Telegram alert if Telegram is linked.
- Changing saved payment details now needs a sign-in from the last 15 minutes, enforced by the database (`0036`). Vendors can no longer delete their payment config, and a payment QR image in use cannot be overwritten.
- A cancelled or fully paid booking now has "Remove customer details", for a customer who asks to be forgotten: it removes their name, phone, the linked inquiry's message and payment screenshots and keeps amounts, dates, payments, refunds and any typed cancellation reason. Migration `0037` must be applied before this is deployed.
- Festive decorations on the vendor dashboard and the sign-in page during the Chinese New Year, Hari Raya Puasa, National Day, Deepavali and Christmas runs (Singapore dates): a strip under the header, an ornament beside the wordmark and a pattern in the empty space below the content. The account menu has a per-device Subtle, Colour or Off choice while a run is on. Nothing shows outside a run, on public pages, on the counter screen, on admin pages or in print.
- `GET /api/merqo/vendor-metrics` gives merqo's vendor dashboard tile the vendor's collected money (net of refunds) and confirmed payments for the last 7 days (today on Free), plus payments waiting to be confirmed.

- A customer who reports a booking deposit or balance as paid now triggers a Telegram alert to the vendor, if Telegram is linked, asking them to check their bank before confirming.

- `GET /api/merqo/vendor-activity` returns a `paynow` field (`{ uen, mobile }` normalized, or `null` without a payment config) so merqo can block repeat 30-day Pro trials by PayNow ID.
- `POST /api/v1/checkout` takes an optional `payment_reference` (`A-Z`, `0-9` and dash, up to 25 characters) that becomes the PayNow QR bill number, so a vendor can match a bank notification to an order. Without it the QR still carries `order_ref`.
- `GET /api/merqo/vendor-metrics` also returns an optional `overview` for merqo's business overview page: sales and refunds for today, yesterday and (Pro) the last 7 days, to-dos (payments to confirm, new inquiries, balances due), the next three booked events and whether payment setup is done. It is left out if any of its reads fails.

### Removed

- The pay page no longer says Google Pay may not accept a PayNow QR whose proxy is a phone number; Google Pay does scan these QRs.

### Changed

- Mutation testing no longer runs on `staging` to `main` promotion pull requests, since each change was already tested on its own pull request. It still runs on feature and hotfix pull requests.
- A signed-in vendor writing to the database directly can now change only a booking's event and balance-due dates, or cancel it (migration `0037`).
- Bumped @merqo/ui to 0.85.1: the legal pages move to version 2026-12-27, which discloses the encrypted database backups and fixes brand casing.
- Bumped @merqo/ui to 0.85.0: during a festival run the dashboard background pattern also runs down the side margins on wide screens, fading out before the content and the side rail.
- Bumped @merqo/ui to 0.84.0: the festive components, plus the shared fixes from 0.82.0 (audit log columns line up with their values, the admin tab strip shows that more tabs are off-screen) and its opt-in admin templates, which PayKit does not use.
- When merqo gives no answer to the legal-acceptance check, a vendor whose cached acceptance is current and under 24 hours old stays in instead of being sent to the accept page (from @merqo/ui 0.84.0).
- Bumped `@merqo/ui` to 0.81.0: SkeletonReveal, Input/Textarea `showCount`, skeleton `delayMs`, StatTile `animateValue`; TabsList sliding indicator, popovers scale from their trigger, DataTable long-token wrapping, 44px PricingLadder toggle.
- Bumped `@merqo/ui` to 0.80.0: the founders offer on the plan page now reads "Limited spots" with no count, cap or end date.

### Fixed

- A README byte that was not valid UTF-8 is now a dash, and the Telegram alerts card test waits for the Send test button to come back before it checks it.
- Admin header shows a single Admin pill, and the Overview shows the Free and
  Pro split under Vendors so its five tiles fill every row.
- Page headings on Plan, Profile, a booking, an inquiry and the admin pages no longer touch the card or control below them.
- The `GET /api/v1/checkout?order_ref=` lookup now has its own rate limit of 180 requests a minute, so a kit's background lookups are less likely to delay payment confirmations.
- The Reports page (`/dashboard/reports`, both tabs) loads again instead of showing "This page didn't load" for every vendor.
- Refunds are now taken off the earnings report, its CSV, the revenue chart, the Free revenue summary and Home's confirmed totals, against the date of the refunded payment. The CSV columns are now `Date,Customer,Revenue (SGD),Refunded (SGD),Net (SGD)`.
- A payment-status callback that times out, hits a network error or gets a 408, 429 or 5xx is now retried twice (after 1 and 3 seconds) with the transaction's current status, so one bad request no longer leaves the kit showing a paid order as unpaid. A failed `kit_api_keys` lookup or a half-configured callback is now recorded as a `payment_callback_failed` event too.
- The plan page's plan cards now link to the merqo account ("Choose <plan>"), except the plan you are on.
- The payment screenshot dialog now announces loading, the amount hint and duplicate warnings to screen readers.
- The `proof-storage-drain` cron now answers 500 when a deletion fails or the run stops early, so Vercel shows the run as failed.
- A payment-status callback whose address is refused, or whose settings lookup throws, is now recorded as a `payment_callback_failed` event.
- A failed Google sign-in or recovery link now logs its reason on the server (`/auth/callback`); the page shown to the user is unchanged.
- Home and Payments gaps: vendors with a payment link or their own QR image can finish the set-up checklist (the PayNow QR preview step is no longer counted for them); a failed read shows "Could not load" on Home (tiles, recent payments, refunds and payment method) and in the Payments list (refunds), hides the Payments count and the checklist, and on Payment setup shows an error instead of an empty form, rather than looking like zero, nothing or no setup; Home's recent payments mark refunds; the ledger's screenshot dialog says when the reused-screenshot check could not run; and the landing page says Free shows the last 30 days and that search, full history, full reports and CSV download are on paid plans.
- A signed-out vendor who opens a link to a dashboard page, such as a booking, now lands on that page after signing in instead of the dashboard home.
- Opening the password reset page without a valid link now says the link has expired instead of asking you to check your connection.
- Payment states no longer mislead: Free vendors see the refund marker on Payments too, the marker shows the refunded amount (also on the booking page, including cancelled bookings), and an unpaid payment of a cancelled booking reads "Booking cancelled" instead of "Awaiting payment" on Home, Payments and the booking page.
- Cancelling a booking with a refund the payment cannot cover no longer cancels it and drops the refund: the amount, payment and plan are checked first, and the dialog shows the largest amount. A refund asked for on an already cancelled booking says it was not saved.
- A cancelled booking no longer shows a QR, image or payment link for a payment that has not been received.
- A booking no longer shows a payment QR, image or link once the customer says they paid or the payment is received, including after the booking is cancelled. A claimed payment on a cancelled booking now asks the vendor to check if the money arrived.
- The new booking, inquiry form, refund, payment setup and public inquiry forms keep what was typed when an error comes back.
- Claimed payments and booking deposits can be accepted from PayKit: claimed rows on Payments have a Review link, and booking payment cards have Mark as paid or Review payment. The confirm page asks again before accepting an unproven payment, including one whose screenshot could not be loaded or checked for reuse, and links back into PayKit afterwards.
- The PayNow QR now carries an expiry date (26/04, Singapore time) and a merchant name limited to letters, digits and spaces (`MERCHANT` when none remain), so Google Pay Singapore accepts it. QRs issued before this change still verify and replay.
- The plan page's closing line under "What paid plans add" now names only paid catalog plans, so it no longer reads "Free and Pro both include everything in PayKit." when the catalog includes Free.
- The pay page stays live after "I've paid" when there is no return address: it says the seller is checking, then shows that the payment was received, or that the seller could not confirm it (do not pay again) and lets the customer send another screenshot. The warning stays after a reload, including for an expired order and for customers who come back after a return address. It no longer tells the customer they can close the page before the seller has answered.
- The plan page now shows PayKit copy: a payments headline, PayKit Free and Pro card text and a Free vs Pro table of payment features, instead of the QKit defaults.
- A booking or balance payment that fails because payment details are not set up now says so and links to the settings, instead of only asking to retry, including on "Retry deposit payment".
- The balance-due badge counts days in Singapore time, so it is no longer a day off before 08:00.
- The inquiry count no longer includes declined inquiries, and a failed load says so instead of "No open inquiries".
- A public inquiry form that cannot be read asks the customer to try again instead of showing "not found".
- When a booking's refunds cannot be read, the page says so and Cancel booking no longer offers a full refund.
- A dashboard deep link is kept when the vendor has to accept updated terms first, and the terms pages use the stricter redirect check.

- On the dashboard, the Payments badge and Home's "Waiting for you to confirm" tile and link now update by themselves (checked every 30 seconds) when a customer reports a payment, without a reload.

### Security

- The CI workflow token is read only (`permissions: contents: read`), closing CodeQL `actions/missing-workflow-permissions` alerts #3 to #10.
- Dependency security fix: `qs` 6.16.0 (pulled in by Stryker's `typed-rest-client`) now resolves to 6.17.1 through a `pnpm-workspace.yaml` override, fixing GHSA-6pq8-jhm2-2vcw.
- Free vendors can no longer read their full transaction history by calling the API directly. Migration 0035 enforces the 30-day window in the `transactions` read policy (claimed rows stay visible so a stuck claim can be confirmed); paid vendors and running Event Passes still see everything. The "older hidden" count and the Home checklist's confirmed-payment step read through a vendor-scoped service-role count so they keep working for Free vendors.

- Dependency security fixes: `vite` 6.4.5 to 6.4.6 (GHSA-p4f5-76q4-ffq7, dev-server RCE); transitive `semver` (6.3.1 to 6.3.2, 7.7.4 and 7.8.5 to 7.8.6), `glob` (13.0.6 to 13.0.7), `terser` (5.51.2 to 5.51.3) and `minimatch` (10.2.6 to 11.0.8) pinned through `pnpm-workspace.yaml` overrides.
- Dependency security fix: `parse5` 8.0.1 (pulled in by `jsdom`) now resolves to 8.1.1 through a `pnpm-workspace.yaml` override, fixing GHSA-wp8c-jm64-5g84 (denial of service).
- Dependency security fixes: every `glob` copy from 9.0.0 through 14.0.5 now resolves to 14.0.6 (GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g), and `minimatch` 11.0.10 and earlier resolves to 11.0.11, through `pnpm-workspace.yaml` overrides.
- Dependency security fix: `es-toolkit` 1.49.0 (reached through `recharts`, used by the revenue chart) now resolves to 1.53.1 through a `pnpm-workspace.yaml` override, fixing GHSA-mc5p-3gj7-h877.

### Changed

- The PayNow pay page (`/pay/{id}`) is one compact phone-first column instead of three numbered sections: the seller and amount lead, a live `mm:ss` countdown replaces "Pay within 30 mins", the QR sits in one card with a short tip, and the screenshot and "I've paid" follow directly. Behaviour is unchanged.
- Moved `@merqo/ui` to v0.77.0. The plan page turns on the `PricingLadder` headline, monthly/yearly billing toggle, Free vs Pro comparison table and FAQ.
- Moved `@merqo/ui` to v0.76.0. Every dashboard page and its loading skeleton now use one of its two `PageContainer` widths, so a skeleton no longer jumps when the page arrives: data and list pages (Home once PayNow details are set, transactions, bookings, reports) are full width, and settings and single-record pages (Home setup state, profile, config, plan, booking and inquiry detail, confirm search and detail, counter detail) use the centred form width. Home's setup state keeps the form width while its skeleton is full width, and Reports was capped narrower than the other list pages. `PageShell` now takes its width from `PageContainer`, and a guard test fails if a `max-w-*` class returns to a dashboard `page.tsx` or `loading.tsx`.
- The counter page polls its status through the shared `usePolling`, so it checks once on open and again as soon as a hidden tab comes back. Added the `--gold` and `--gold-foreground` tokens that `Badge`'s gold variant reads. The white boxes behind QR codes are kept, with a note that scanners need the contrast.
- The hosted pay page shows its three steps as numbered headings (Pay, Add your payment screenshot, Tell the seller), ticks the screenshot step once one is attached, says "Sending…" or "Saving…" while a tap is working, and moves focus back to the upload control when "I've paid" is tapped with no screenshot.
- The counter page shows a customer's claim in the warning tone with a "Check screenshot" link to the confirm page, reminds the vendor to mark paid only once the money shows in their bank, and says "Updates stopped" with a Refresh button when status polling stops.
- The confirm page and screenshot dialog colour the amount check (success when found, warning when not), and the done state after accepting a payment shows a success tick.

- Moved `@merqo/ui` to v0.74.1. `DialogContent` and `AlertDialogContent` default to a `minmax(0,1fr)` grid column, so a wide child can no longer widen a dialog.
- Moved `@merqo/ui` to v0.74.0. Its `Footer` no longer reserves bottom space for `BackToTop` unless asked, so footers on phones are shorter. `SiteFooter` gains a `reserveBackToTop` prop, passed only by the landing page, the one page that renders `BackToTop`.

## [0.15.0] - 2026-12-06

### Added

- A phone-first confirm page at `/dashboard/confirm/<transactionId>` (and a lookup by `?kit=&order_ref=`) to accept or decline a payment with its screenshot, and a counter page at `/dashboard/counter/<transactionId>` with a full-width PayNow QR and "Mark paid". Both notify the originating app and honour a valid `return_to`.

### Changed

- The shared Privacy Policy gains an "Order receipts by email" section and lists Resend as a sub-processor (shared UI bump to v0.73.2); vendors are asked to accept the 2026-12-06 version on next sign-in.
- Bumped `@merqo/ui` to pick up the shared `signup_disabled` sign-up message; the local copy of that mapping is removed.

### Fixed

- The 404 page description, error-page retry button and digest text use readable sizes on 390px phones (shared UI bump).

## [0.14.0] - 2026-12-06

### Changed

- The automatic screenshot amount check now runs only for Pro and Event Pass vendors. Free vendors still claim and confirm as before and see no amount hint on proof.

## [0.13.1] - 2026-12-05

### Fixed

- A refunded payment now shows "Refunded" (or "Partly refunded") on the Payments page straight after recording the refund, and a fully refunded row no longer offers Refund.
- Sign-up shows "New sign-ups are closed right now" when Supabase has sign-ups disabled, instead of a generic error.
- A repeated create-checkout for the same order returns the same hosted pay link instead of invalidating the earlier one, so the customer's first redirect no longer lands on "This payment link is not valid". Requires the new `PAY_TOKEN_SECRET` server env var. Rotating it revokes every issued link.
- The pay page save-QR helper, screenshot note and attached file name use 16px text on 390px phones.

## [0.13.0] - 2026-12-04

### Fixed

- The hosted pay page (`/pay/[id]`) and its notices use 16px body text and larger spacing on 390px phones.
- Brand display casing: kit names read QKit and PayKit in visible copy, the umbrella brand is lowercase merqo (footer "© 2026 merqo"), and `@merqo/ui` is repinned to v0.70.0.
- On phones the Payments table now shows Status under the amount and puts Proof and Refund in one Actions cell, so Refund is reachable at 390px without scrolling.
- The dashboard README names `StatTile` for the Home status captions instead of the deprecated `StatCard`. Documentation only.
- Living docs now use the same brand display casing (PascalCase kit names, lowercase merqo). Documentation only.
- AGENTS.md and DESIGN.md use the same brand display casing. Documentation only.

## [0.12.0] - 2026-12-02

### Changed

- `@merqo/ui` is now v0.68.0. In the account menu, Text size is a "Text size · 100%" submenu of preset sizes (75% to 200%) under a new "Preferences" label, replacing the inline A-/100%/A+ buttons.
- Payments, Plan, payment setup and the admin overview, vendors and activity pages now use more of the shared `@merqo/ui` components (stat tiles, sections, cards, data tables). Payments shows one table at every width, with the Kit and Created columns hidden on phones. Behaviour, plan limits and copy are unchanged.
- Bookings, inquiries and their detail pages now use the shared Merqo section, card and empty-state components.

## [0.11.3] - 2026-12-02

### Changed

- The earnings CSV, its download and the More sheet's wide-screen close now use the shared `@merqo/ui` `csvCell`, `downloadCsv` and `useMediaQuery` instead of local copies. The downloaded CSV now starts with a UTF-8 byte-order mark so Excel reads non-ASCII names correctly; its content is otherwise unchanged.

## [0.11.2] - 2026-12-02

### Security

- API routes no longer log unvalidated vendor or booking IDs from the URL.

## [0.11.1] - 2026-12-01

### Changed

- Landing, FAQ and onboarding copy now say paykit is deployed and in early access (the "In build" badge and "not yet tried with vendors" lines are gone) and that paykit never holds your money, which goes straight to your own account.

## [0.11.0] - 2026-12-01

### Security

- Removed `POST /api/v1/vendors/{vendor_id}/config`: any kit key could rewrite a vendor's PayNow payee. Vendors set payout details in the dashboard only.
- `GET /api/v1/vendors/{vendor_id}/config` now answers 403 to every kit except qkit.
- `GET /api/v1/bookings/{booking_id}` now answers 403 to every kit except qkit, since bookings carry no kit column to scope by.

### Changed

- The dashboard Home and Reports pages now use the shared `@merqo/ui` `DataTable`, `Section`, `ElevatedCard`, `EmptyState`, `StatTile` and `SegmentedControl` instead of hand-rolled lists, cards and tabs. Data, plan gates and copy are unchanged, except that on Home only the amount in a recent-payment row is the link (it was the whole row), and the Kit column is hidden on phones.
- The reset-password page now uses the shared `@merqo/ui` `ResetPasswordForm`, so its checking, expired-link and retry states, field errors and password-requirements hint match the other Merqo kits. Validation, error copy and the redirect to the dashboard are unchanged.

## [0.10.2] - 2026-12-01

### Fixed

- Landing phone mockups use rem font sizes so the dashboard Text size adjuster scales them with the rest of the page. Their size is unchanged at 100%.

## [0.10.1] - 2026-12-01

### Security

- Pinned `cross-spawn` to 7.1.2 through a pnpm override to clear advisory GHSA-ghv9-86vm-4v8m.

## [0.10.0] - 2026-12-01

### Added

- Payments ledger: a "View screenshot" button on rows where the customer uploaded a payment screenshot (all plans), opening the image with an amount hint and a warning when the same screenshot was used on another payment. The link is made when the dialog opens, only for your own payments.

## [0.9.0] - 2026-12-01

### Added

- The hosted pay page honours a checkout's `expires_at`: a pending order past it shows "This order has expired" instead of the QR, the customer's "I've paid" is refused server side after the deadline, and an open page shows "Pay within N mins". Claimed and confirmed payments, and orders with no expiry, are unaffected; the v1 API is unchanged.

## [0.8.0] - 2026-12-01

### Added

- A "Text size" row in the dashboard account menu (A-, percent reset, A+) that scales dashboard text and is remembered per browser.

### Changed

- `@merqo/ui` re-pinned to v0.67.0.

## [0.7.0] - 2026-12-01

### Added

- Home overview: a "Confirmed today" card (Singapore day) and a "Recent payments" list of the five newest payments, each opening the ledger (filtered to its reference on paid plans), with a "View all payments" link and a quiet empty line.
- Phone list rows for Payments, Bookings and Inquiries below 640px: amount or name with status, then kit or date, and a tap to reveal the reference and the row's action (Refund, View booking, View inquiry). The tables are unchanged from 640px up.
- Mobile-first dashboard shell: a bottom tab bar below 1024px (Home, Payments with a badge for payments waiting to confirm, Bookings, Reports, More), a left rail from 1024px (the top bar keeps only the account menu), and a More sheet holding Payment setup, Profile, Plan, a Setup guide row that reopens the Home checklist, and the legal links. "Overview" is now "Home". One nav config (`src/lib/nav.ts`) drives all three. A `PageShell` component gives pages one title/description/action frame and the shared widths, and the loading skeleton now matches a list page (title, two stat cards, five rows).
- A "Get set up" checklist at the top of Home: add PayNow details, preview your QR, take and confirm a first payment (progress "N of 3"), plus a greyed optional "Coming soon" GST step. It can be dismissed, and shows a short "You're set up" state once the three steps are done. New `vendor_prefs.onboarding_dismissed_at` and `qr_previewed_at` columns (migration 0034) hold the dismissal and the first QR preview; `reopenOnboarding` clears the dismissal.
- Design spec for the vendor dashboard's mobile-first shell, navigation and first-run onboarding (`docs/superpowers/specs/2026-11-27-p1-shell-design.md`), with page-audit screenshots. Documentation only.
- Paging tests for `/admin/activity`: next/previous links at the page boundaries, the second page's rows, and the action and from/to filters kept in every paging link.

### Changed

- The site footer uses the shared compact layout from `@merqo/ui` (one row on desktop, short rows on a phone), with the tagline "a Merqo kit" and "© 2026 Merqo", matching qkit.
- Landing page redesign in qkit's composition: a two-line hero with the pay page in a realistic iPhone frame (`PhoneFrame` with a Safari bar) and the qkit to paykit flow named; the three-step journey is now a `DeviceStory` pairing the customer's iPhone with the vendor's `TabletFrame` (tap I've paid, then Confirm payment); the sample ledger and report use shared `Section` and the closing call an `ElevatedCard`. The old `PaymentJourney` and bank-app screen are removed.
- Payment setup uses the shared `RadioGroup` from `@merqo/ui/primitives` and the inquiry form error uses the shared `FormError`; the local `radio-group` copy is removed. Amber palette classes on the balance-due badge, the inquiry "new" badge and the pointer URL warning are replaced by a new text-safe `--warning` token (`text-warning`).
- Repinned `@merqo/ui` to v0.65.1 (35444a3). Signed-in landing header: the Dashboard link now sits the same distance from About as FAQ does, so the nav links are evenly spaced from the small breakpoint up. The jump also takes in 0.65.0; no kit code changed.
- Repinned `@merqo/ui` to v0.64.1 (855c2fd). Auth error messages for rate limits and network failures now match on word boundaries; no exports changed.
- Repinned `@merqo/ui` to v0.64.0 (1de01b1). Pro is the only paid plan in the copy: the Starter mentions are gone, and the plan ladder takes the new catalog shape.
- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Inline form errors in the booking, refund, reschedule, cancel, inquiry-settings and payment-setup forms use the shared `FormError`.
- Form dollars convert through the shared `dollarsToCents`, so amounts such as `S$1,234.50` are accepted and `1.005` rounds to 101 cents.
- The dashboard's start-of-today and start-of-month use the shared `startOfSgDay`.
- The Admin and Home loading states use the shared `StatTileSkeleton` and `ListSkeleton`.
- The terms-check error page heading uses the shared `PageHeader`; the landing ledger mock formats amounts with `formatMoney`.
- Repinned `@merqo/ui` to v0.62.1 (About page kit status copy, footer and nav tap targets of at least 44px).
- Reverted #274: the landing hero is the switchable Waiting/Paid/Confirmed pay-card object again and the three-step payment journey is restored; the qkit order phone is removed. The hero and `/faq` now carry an "In build" badge ("Built, not yet tried with vendors.") instead of "In pilot with Merqo stalls", since paykit is not live with vendors.
- Repinned `@merqo/ui` to merqo-ui commit dcaf1100 (v0.62.0, from e468ecd2 / v0.61.2). It adds `DashboardNav`'s opt-in `mobileNav="none"`, which paykit now uses so the phone header has no burger; other kits are unaffected.
- The Payment setup page is now the same `max-w-2xl` width as Profile and Plan.
- The dashboard spotlight tour is retired for every vendor and its component, steps and server action are removed. `vendor_prefs.tour_seen_at` is kept and now only means "already onboarded", so existing vendors see the checklist only if their payment setup is missing; Home no longer stamps it.
- The landing page now follows the Merqo public-site direction: the hero is a phone showing a sample pay page with an Awaiting payment / Marked paid / Received switch (the dashboard's labels and colours, used across the page), a three-step journey (customer pays, taps "I've paid", vendor confirms) plays as you scroll and rewinds on scroll up (a tap on its buttons plays a step too, and with reduced motion only the buttons play it), the FAQ is three rows linking to `/faq`, an "After the payment" block shows a sample payments ledger and report (labelled as sample data), and a closing call in the FAQ column carries the waitlist link. On phones each journey step shows its two screens side by side. The separate how-it-works steps and "money goes to you" sections are folded into these.
- Repinned `@merqo/ui` to merqo-ui commit e468ecd2 (v0.61.2, from c0f1f23d / v0.61.1). The shared `/about` page now says paykit is "in pilot with Merqo stalls" instead of "in build".
- Repinned `@merqo/ui` to merqo-ui commit c0f1f23d (v0.61.1, from d9ba206c / v0.60.0). It includes the 0.61.0 data shapes (`Money`, `Timestamp`, `align: "end"`) plus the TS2742 fix to the package's prepare build.
- Money and time use `@merqo/ui`'s `Money`, `Timestamp`, `formatMoney`, `formatDate` and `formatDateTime` instead of local helpers (`formatCents`, `formatDate`, `formatSgtDate`, `formatSgtDateTime` removed). Amounts now read "S$4.50" with thousands separators, dates "7 Nov 2026" and date-times "7 Nov 2026, 1:30 am" (seconds dropped), all in Singapore time. Money columns in the bookings, transactions and earnings tables are right-aligned.

### Fixed

- Landing nav "Sign in" and "Join the waitlist" no longer shrink to 32px on tablets; they keep the shared 44px touch height.
- Preset warnings for Stripe and HitPay links no longer use an em dash.
- The Home page heading now reads "Home" (it said "Payments"), and on a phone the More tab is marked as the current page while you are on Payment setup, Profile or Plan.
- The plan page's "Change plan in your Merqo account" link now goes to merqo's `/dashboard` (the vendor dashboard with each kit's plan card) instead of `/account`, which does not exist and returned a 404.
- A Free vendor's claimed payments (customer marked paid, waiting for the vendor to confirm) older than 30 days are now listed on Payments, in All and under `?status=claimed`, so the dashboard's "Review these payments" count and the list agree. Other payments stay limited to the last 30 days, and the "older payments" note no longer counts claimed rows. Paid plans are unchanged.
- A vendor with stale terms no longer lands on `/legal/accept?reason=unavailable` when the legal cache has expired: the status re-read now bypasses Next's fetch memoization, so it sees the fresh answer instead of the pre-check row.
- Migration 0033 grants the service role `select` on `paykit.rate_limits`, fixing the 500 on the `/admin` overview for databases built from migrations (permission denied, 42501).
- Deep links into the vendor dashboard (bookings, transactions, reports and the rest) now survive the sign-in and legal-acceptance gates: every dashboard page passes its own path and query as the return destination, and a vendor with stale terms is sent to `/legal/accept?next=...` instead of losing the link.
- Transaction, admin activity, admin vendor and admin overview timestamps are pinned to Asia/Singapore, fixing a hydration mismatch (React #418) where the server (UTC) and browser rendered different dates.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- `/admin/activity` filters and pages in the database (action and date range, `Page X of Y`), so every audit entry is searchable; the latest-1000 window and its notice are gone.
- A signed-out vendor who opens `/dashboard/config?return_to=...` now keeps `return_to` through sign-in (password, Google and email link) via a same-origin `next` path, and the saved state offers "Back to your booth" as the primary button.
- Ledger, bookings and admin lists share one failed-read card, one link-based pager (the ledger pager is now plain anchors with Previous/Next at 44px) and one filter select style with the Input focus ring; filter selects are 44px tall.
- Bookings list uses the shared `PageHeader`, shows counts on the Inquiries and Your bookings sections, and adds search by customer name or phone, a status filter, clear-filters and 20-per-page paging (URL `q`, `status`, `page`, Zod-validated and applied in the query).
- Booking detail splits into Customer, Amounts and Booking ID sections instead of one boxed card, and the customer phone links to call and WhatsApp (shared with the inquiry page). The "Booking" and "Inquiry" eyebrows are gone.
- The Free-plan refund hint on cancelling a booking now says refund tracking comes with Starter or Pro and links to the plan page.

### Added

- `/admin/vendors` searches by stall name, email or vendor id and pages 25 at a time; `/admin/activity` filters by action and date range and pages the audit log. Query values are Zod-parsed, a page past the end redirects to the last page, and a failed read shows a retry state instead of the empty state.
- Recent-activity rows on the admin overview, and each target on `/admin/activity`, link to the vendor they concern. Pager links are real anchors, and a notice says when the activity window (latest 1000 entries) is full.
- Payments list: search (reference or title, Starter and Pro), status and date-range filters, and real pagination (25 per page) replacing the 200-row cap. Filters live in the URL; `?status=claimed` deep-links to payments waiting for confirmation. Free vendors see search locked with an upgrade note and an "N older payments hidden on Free" notice; a crafted `from` can never reach rows past the 30-day cutoff (`resolveListRange`).

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- The admin header and tabs, `/mfa` and the dashboard error boundary use the shared `AdminShell`, `AuthShell` and `ErrorPage` from `@merqo/ui`; the local `admin-nav.tsx` is removed. The repeated "Admin" eyebrows are gone.
- Reports: the locked-tab copy now says what Starter and Pro give you (best days and hours, CSV for your accountant), the Free summary uses the shared `StatCard`, and the "Ledger" and "Insights" eyebrows are gone.
- AGENTS.md plan-gate line now matches the pricing spec.
- Redesigned the public landing to follow qkit's: a vendor-worded headline, a sample pay-card hero copied from the real pay page (non-payable QR), a how-it-works section, a full-width funds statement, and one FAQ and closing-call section (`@merqo/ui` `FaqRows`, reusing the `/faq` answers), all on one spacing scale. The removed body gradient also changes the dashboard background.
- Replaced the "In build" badge and "Built, not yet tried with vendors." with one "In pilot with Merqo stalls" line; removed the decorative stat row, the icon card grid, the eyebrows and the body gradient wash.
- Dashboard home shows the SGD amount waiting to be confirmed next to the count (linking to payments), and this month's confirmed amount next to the payment count. A vendor with no payment setup sees one setup prompt instead of empty cards.
- Plan page links to the Merqo account, offers a retry when prices are unavailable, and tells Free vendors what paid plans add and how many older payments Free hides.
- Removed the repeated eyebrow labels from the home, plan, payment setup and profile headers.
- The pay page names what happened and the buyer's next step in every state: an invalid link (new `not-found.tsx`), too many tries, a failed load and a recorded payment, using the stall name where the page already has it. Notices are left-aligned.
- The inquiry form has its own not-found page and its error messages say to contact the business where retrying will not help.
- A failed Merqo terms check (outage) still blocks the vendor but now redirects to `/legal/accept?reason=unavailable` with "We couldn't check the terms right now" and a retry link, instead of claiming the terms changed. `reason` is Zod-validated and the retry path is same-origin only.

## [0.6.1] - 2026-11-23

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Repinned `@merqo/ui` to merqo-ui commit d9ba206c (v0.60.0, from 94eb4548 / v0.59.1).
- The landing nav collapses About and FAQ into a burger menu below `sm` (`@merqo/ui` v0.59.1 `LandingNav` `links`), keeping the header on one line on phones.
- `/legal/terms`, `/legal/privacy` and `/legal/accept` now render the shared `LegalPage` and `AcceptTermsPage` from `@merqo/ui` (with the paykit wordmark linked home); the local `accept-form.tsx` is removed. `LegalPage` is rendered through a small client wrapper because the published bundle drops `LegalDocument`'s client boundary.

### Fixed

- Signed-in visitors got HTTP 500 on the landing page, `/about` and `/faq` because `next/link` was passed from a Server Component into the shared `LandingAccountNav`. The nav is now wired inside a Client Component (`components/landing/account-nav.tsx`).
- Every dashboard page returned HTTP 500 ("Invalid hook call") because `tour-steps.ts` rendered the transaction status badge at import time, and that badge now includes a hook-using `InfoTooltip`. The example badge is rendered when the tour starts instead.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- The dashboard account menu now shows the vendor's stall name, using the shared `accountLabel` from `@merqo/ui` v0.58.0 (repinned from v0.56.0), so it matches the landing nav. With no stall name it falls back to the auth name or the email local part, never the full email, and the "Your account" fallback is gone.
- Repinned `@merqo/ui` to v0.57.0 and mounted its `AppLinkProvider` (with `next/link`) once in the root layout through `components/app-link-provider.tsx`. The dashboard navigation and landing account nav no longer take a `LinkComponent` prop, so a Server Component can no longer pass a function into a client export.
- Repinned `@merqo/ui` to v0.56.0. The landing page, `/about` and `/faq` now use the shared `LandingAccountNav` and `toNavUser` in place of paykit's own account menu wrapper. The nav shows the vendor's stall name, falling back to the auth name or email.

### Added

- `DESIGN.md`: paykit's own design values, starting with a "Public pages" section that links to the shared public-page rules in `@merqo/ui`.

- `/reset-password`: a page where a vendor who followed a password-reset email chooses a new password, with the same weak-password feedback and "Password requirements" tap hint as sign-up, and an expired-link state that points back to sign-in. "Forgot password?" now sends the link to it through `/auth/callback?next=/reset-password`. Links sent through `/auth/confirm` still land on `/dashboard/profile` until the recovery path in `/auth/confirm/verify` is pointed at it.

- The footer, on the public pages and in the dashboard, now links to `/faq` after About, using the new `faqHref` prop from `@merqo/ui` v0.51.0 (repinned from v0.50.1).

- `/faq`: a public page with nine answers in three groups, built on `FaqPage` from `@merqo/ui` v0.50.0 (repinned from v0.49.1), with FAQPage JSON-LD. The nav's FAQ link now goes to `/faq` on every screen size instead of jumping to the landing section on wide screens only.

- `/auth/confirm` and `/auth/confirm/verify`: Supabase auth emails can link to this app's own origin. The page only shows a Continue button; the button's POST verifies the token, then lands on `/dashboard` (recovery goes to `/dashboard/profile`). Failures go to `/login?error=link`, which now shows "That link is invalid or has expired. Request a new one." `/auth/callback` is unchanged.

- Sign-up: a weak password now shows the rule that failed (too short, missing character types, or found in a data breach) instead of "Choose a longer password and try again.", and a "Password requirements" tap hint appears in sign-up mode.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Deleting an inquiry now uses the shared `ConfirmDialog` from `@merqo/ui`: it names what is lost, stays open with the error if the delete fails, and works by touch.
- The "Copy inquiry link" button uses `CopyButton`: it now shows a "Copied" state and a failure toast when the clipboard is blocked. The booking ID copy button also toasts when the clipboard is blocked. The cancel-booking dialog confirm is now an `AsyncSubmitButton` styled with the semantic destructive classes inside a form, keeping its "Cancelling…" pending label. `MoneyField` stays because its decimal-string form value does not match `useMoneyField`'s cents contract.
- The booking ID copy button, the earnings CSV download and the refund submit button use `CopyButton`, `downloadBlob` and `AsyncSubmitButton` from `@merqo/ui` instead of local copies. The "Booking ID copied" toast is gone; the button shows its own "Copied" state.
- Moved `@merqo/ui` to v0.54.0 (commit 378bd898), from v0.51.0. paykit now defines the `--success` token (light and dark) and exposes it as the `success` colour, which `DeltaPill`'s up state needs.

- Landing "Why paykit" grid: the Pricing tile is removed (the FAQ still carries the pilot pricing line), and the "Extracted, not rewritten" tile becomes "A QR engine already in use", saying the QR codes come from the engine qkit already runs for vendors.
- `DESIGN.md`: the two "Open items" about landing radius and the hero glow are removed because both are fixed, and the Radius and Product object bullets are split onto separate lines.
- Landing surfaces (benefits, checkout card, FAQ) use `rounded-lg`, and the blurred glow behind the hero is removed, following the shared public-page rules. The hero no longer fades in on load, and the unused `fade-rise` animation is removed.
- Next.js and `eslint-config-next` move to 16.4.6 (from 16.4.2), clearing GHSA-mfr8-8qww-v76h (information disclosure through `'use cache'` and `unstable_cache`, affecting 16.3.0 to 16.4.4). No paykit source change.
- `@merqo/ui` moves to v0.50.1 (from v0.50.0). Footer links now have a 44px minimum touch height and a visible focus ring at every width, and the footer reserves bottom padding so the fixed Back to top button no longer covers links. No paykit source change.
- A proxy test now pins the CSP nonce and signed-out reachability of `/auth/callback`, `/auth/confirm` and `/auth/confirm/verify`.
- The Free plan now shows the last 30 days of transactions with a note that older ones are kept, reports show only today's and yesterday's totals (Singapore date), and the earnings report, CSV export and automatic proof amount check need a paid plan. Nothing is deleted; payments and manual confirmation stay unlimited. Shared windows live in `src/lib/free-limits.ts`.

### Fixed

- Signed-in vendors on `/`, `/about` and `/faq` now get the account menu (avatar, Get help, Feedback, Sign out) next to a Dashboard link in the nav, instead of a lone Dashboard button with no way to sign out.

- `@merqo/ui` repinned to v0.54.1: the legal gate no longer caches a failed legal-status check and retries idempotent Supabase and merqo calls once on a dropped connection, which fixes the sign-in loop through `/legal/accept`.
- The plan page no longer shows the Event Pass block; Event Pass is a qkit offer.
- Paid revenue reports and the earnings report now group payments by Singapore date instead of UTC, so a payment made between 00:00 and 07:59 SGT lands on the right day and matches the Free Today and Yesterday totals; the default earnings year follows the Singapore year too. The plan page now highlights Pro and sends the kit credential when it fetches the plan catalog (the page still renders without it).
- `new-booking-dialog.dom.test.tsx` no longer fails intermittently: the amount-error assertions now wait for the form action to set the error instead of reading it synchronously after the click.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- `/login` now renders the shared `AuthShell` and `LoginForm` from `@merqo/ui` (about 315 lines down to about 170). Password sign-in, sign-up, Google, forgot-password, the "Check your email" card, the `?error=oauth` and `?mode=signup` links, the redirect to `/dashboard` and every vendor-facing message are unchanged. Visible differences: uppercase labels and `rounded-xl` controls, "New here?" in the mode toggle, no input placeholders, inputs disabled while a request runs, an empty-email forgot-password shows "Enter your email first." in the alert line instead of under the field, the sign-in heading is larger and left-aligned, the pending button label is "Please wait" without an ellipsis, and the email field is empty after "Back to sign in". The gaps are listed in `docs/merqo-ui-login-gaps.md`.
- Bumped `@merqo/ui` to v0.49.1 (commit 016f59f6). Cards have 16px corners with a medium shadow, the back-to-top button transitions, and the footer is compact on mobile.
- Bumped `@merqo/ui` to v0.46.0: the plan page price ladder now shows a notice that Merqo is free during the pilot.
- Bumped `@merqo/ui` to 0.45.1 (commit 6bd6bd7b; never 0.45.0, which does not build on clean installs). Root `error.tsx`, `not-found.tsx` and a new `global-error.tsx` now render the shared `ErrorPage`, `NotFound` and `GlobalError`, with the same copy and actions. The error page now also shows Next's digest as a "Reference: <digest>" line when one is supplied. `dashboard/error.tsx` stays local because it renders inside the dashboard shell, with a path-scoped `merqoNoLocalCopies` allow entry.
- `Skeleton`, `FORM_LABEL_CLASS`, `FORM_ERROR_CLASS` and `FormError` come from `@merqo/ui`; the local `src/components/ui/skeleton.tsx` and the form-class constants in `src/lib/utils.ts` are removed. Skeleton now stops pulsing under reduced motion. The profile form and the pay page render inline errors through `FormError`; profile errors gain `role="alert"`.
- Bumped `@merqo/ui` to 0.44.2: the terms, privacy policy, pilot agreement and About text are reworded so charging and incorporation are conditional and Merqo is described as a personal software project. The terms and privacy versions move to 2026-11-10, so signed-in vendors are asked to accept again.
- The MFA form and the wordmark now use the shared `MfaForm` and `Wordmark` from `@merqo/ui`; `src/app/mfa/mfa-form.tsx` and `src/components/landing/wordmark.tsx` are thin adapters that keep paykit's Supabase wiring and "Pay" accent. Same messages and redirect; the shared form uses `rounded-xl` controls (was `rounded-lg`), strips non-digits as you type (`pattern="[0-9]*"`), disables the input while checking, clears the error on edit, stays pending after a successful verify until the route changes, shows "Verifying" while checking, and shows thrown errors as the same wrong-code or setup copy.
- The `/supabase-migrate` skill no longer tells readers to regenerate DB types: it applies migrations, and `src/lib/db-types/` is edited by hand.
- `AGENTS.md` now points schema edits at `src/lib/db-types/` (the hand-maintained files behind the `src/lib/types.ts` barrel) instead of `src/lib/types.ts`.

## [0.6.0] - 2026-11-10

### Added

- Loading skeletons for `/admin/*` and `/mfa`, so these pages no longer show a blank screen while their data loads.
- `knip.json` for the dead-code check (`pnpm dlx knip@6.44.2 --no-progress`), and a sweep record in `docs/meta/2026-10-24-fresh-eyes-sweep.md`.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Removed the unused `@eslint/eslintrc` and `@tailwindcss/typography` dev dependencies, and deleted or un-exported symbols nothing imports (unused form input types, `FIELD_INPUT_CLASS`, `REPORT_TABS`, `MAX_INPUT_PIXELS` and similar). `metrics.ts` now reuses `MS_PER_DAY` from `utils.ts`. No behaviour change.
- Kit auth failure reasons in `auth_failures` changed to the shared wording: `missing/malformed Authorization header` is now `missing or malformed Authorization header`, and a malformed bearer token (`malformed bearer token`) is now recorded with that same new reason. The unknown-slug and secret-mismatch console warnings no longer include the kit slug; it is still in `auth_failures`.
- Client IP detection stops at the first trusted header that is present: a bad `x-vercel-forwarded-for` gives no address and the request goes to the `unknown` rate-limit bucket instead of falling through to `x-real-ip`.
- Bumped `@merqo/ui` to 0.44.1: the shared kit-auth per-slug bucket counts failed attempts only, so a valid key is never blocked and paykit no longer needs a slug backstop.
- Removed the unused `class-variance-authority` dependency.
- Replaced the kit-local copies of `@merqo/ui` pieces with the shared exports and deleted them: `action-result`, `merqo-url`, `theme-props`, `brand-icon`, `security-headers`, `hooks/use-async-action` and `cn`. Supabase clients, rate limiting, kit auth and the legal gate stay as thin wrappers that bind the shared factories to paykit's schema, env and RPC store; `kit-callback` is now `payment-status-callback` and posts through `postKitCallback`. `merqoNoLocalCopies` is enabled in `eslint.config.mjs` so copies cannot return. Behaviour changes from the shared code: an invalid IP header counts as `unknown`, kit auth also rate-limits per kit slug, and callback and auth failure logs carry less detail.
- Replaced the local badge, button, checkbox, dialog, input, label, textarea and tooltip primitives with `@merqo/ui/primitives`. Buttons and inputs grow to 44px on touch screens, and the tooltip uses the shared popover look. Only radio-group and skeleton stay local.
- Re-pinned `@merqo/ui` to v0.44.0 (commit 250a4edd): new legal text (`LEGAL_VERSIONS` 2026-11-08), so vendors re-accept the terms.

### Fixed

- A failed `payment_evidence` write no longer leaves its just-uploaded screenshot in storage. Each upload attempt now writes its own object (`vendor/transaction/uuid`), so concurrent uploads cannot delete each other's screenshot; older rows keep their `vendor/transaction` path and readers use the row's `storage_path`.

### Security

- A payment screenshot is deleted from the `paykit-payment-proofs` bucket when its `payment_evidence` row is deleted, directly or by cascade from the transaction (X-26). Migration 0032 queues the path; `GET /api/cron/proof-storage-drain` (daily Vercel Cron, `CRON_SECRET` bearer) removes the objects, skipping any path a live evidence row still uses; an update that changes `storage_path` queues the old object too.
- `paykit.auth_failures.ip` is set to NULL after 30 days by `purge_auth_failure_ips()` (migration 0031, daily pg_cron job); the failure rows are kept (X-26).

## [0.5.2] - 2026-11-07

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Claim, unclaim and confirm share one typed handler, `runTransition` in `src/lib/payment-transition.ts`; responses are unchanged.

### Fixed

- A failed write to the legal acceptance cache no longer gates a vendor who has accepted the current terms; the failure is logged and the real result is returned. The accept action likewise no longer fails after merqo records acceptance when its cache write fails.

## [0.5.1] - 2026-11-07

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Database types split from one 570-line file into `src/lib/db-types/` by domain, with `src/lib/types.ts` kept as a type-only barrel; no type shapes changed.
- `@merqo/ui` moved to v0.42.1 (commit 53ec5baa47e29e4d7acc23180cba63aa9539d5af). Page header, empty state, stat card and plan chip now come from the shared package; the local `PageHeader`, `EmptyState`, `Stat` and navigation `TierBadge` are deleted. Page titles lose `tracking-tight`, stat tiles gain the shared card shadow, and the Pro plan chip uses the shared tint instead of mint.
- Bookings forms and dialogs restyled to the qkit baseline: booking and inquiry detail pages use the shared page header, dialogs share one title, description and footer layout, money fields are labelled S$ decimal inputs with inline errors, free vendors see a refund-tracking hint, and copy drops "checkout" and "Terms version" jargon. Error messages read "Could not ... Try again." and toasts have no trailing period.
- Payment setup page uses the shared page header; payment method and payee ID type radios sit in labelled fieldsets with accessible names matching their visible text, and the save confirmation is a status message with an icon. The return link now reads "Go back".
- Landing page tidied to the qkit-style baseline: new hero headline, one eyebrow style, no shadows or radius drift, and plainer copy.
- Admin area restyled to the qkit baseline: shared page headers and empty states, accessible section tabs with `aria-current`, flat cards, plain status labels and "Not set"/"None" placeholders.
- Profile page: shared page header, two groups (Business, Account) and plain copy.
- Payments ledger restyled to match the rest of the dashboard: a "Payments" page header, "Reference" column, plain status labels (Awaiting payment, Marked paid, Received; Awaiting deposit for bookings), dashed empty states and tables that scroll instead of overflowing on mobile.
- Stats and Earnings are now one Reports page (`/dashboard/reports`) with Overview and Earnings tabs. The old `/dashboard/stats` and `/dashboard/reports/earnings` URLs redirect to the matching tab and keep `year`. The earnings year arrows have accessible labels and 44px targets, and empty tabs show a dashed empty state.
- Release flow is now `feat/*` | `fix/*` -> `staging` -> `main`. Vercel's git integration deploys `staging` to paykit-staging.merqo.io (`vercel.json` enables `staging`), CI also runs on pushes to `staging`, and the `staging-sync` workflow no longer calls the Vercel deploy hook (the `VERCEL_STAGING_DEPLOY_HOOK` secret is unused).
- `@merqo/ui` pinned to commit e641d602cd1f4e4a1e7a4d6fd463ba26661de9ad (tag v0.41.0 pending). Tier labels (Free / Starter / Pro) in the client navigation now come from its shared `tierLabel` helper, and the account menu moves "Payment setup" to the top.

### Added

- Local `PageHeader` and `EmptyState` components for dashboard pages. The dashboard home is now a status hub (payment method or "Not set", payments to confirm, this month's count).
- The hosted pay page shows "Paying <seller name>" above the amount (the vendor's PayNow payee name, else their inquiry form business name) and shows claim, upload, resize and save errors inline instead of in toasts. Recovery and heading copy is plainer ("Scan to pay with PayNow"; "If you have already paid, do not pay again.").
- The vendor plan page renders the shared `PricingLadder` (`@merqo/ui` v0.39.0) from merqo's public plan catalog, highlighting All Access, and shows a calm "Prices are unavailable right now" line when the catalog cannot be fetched. `merqoBaseUrl()` in `src/lib/merqo-url.ts` replaces three duplicated base-URL helpers.
- `POST /api/merqo/entitlement` receives merqo's per-vendor entitlement push (bearer `MERQO_PROVISION_SECRET`) and caches it in `paykit.vendor_entitlements`. A stale or replayed `issued_at` is a successful no-op, decided atomically in the new `apply_vendor_entitlement` function.
- `paykit.vendor_is_entitled` is the single gate for Pro-only features: paid and unexpired, or an event pass currently running. The refunds insert policy and the refund-total trigger now read it.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- The dashboard nav bar shows only Payments, Bookings and Reports. Payment setup moved into the avatar menu next to Profile and Plan, the tier chip is readable, and the shell uses qkit's page width and padding. The onboarding tour now points Payment setup at the avatar menu. The plan page uses `PageHeader` and no longer has a back button.
- Sign-in, two-step sign-in, terms acceptance, inquiry form and error pages use flatter, smaller qkit-style layouts with 44px controls and plain copy. Sign-in errors are mapped to short sentences (for example "Wrong email or password. Try again.") instead of raw Supabase messages, a missing email on "Forgot password?" shows an inline field error, and the dashboard error page links back to the dashboard.

### Removed

- Paykit no longer owns pricing. The `vendor_payment_config.plan` column, the `pricing` table, `lib/pricing.ts`, the admin pricing form and plan toggle, the plan-page upgrade request, the dashboard Pro nudge and their server actions are gone. Vendors on Pro were migrated to open-ended paid cache rows that merqo's next push replaces. The plan page now shows the current plan and points to the Merqo account.

### Security

- The client IP for rate limiting no longer trusts the first `x-forwarded-for` hop, which a caller can spoof. It reads `x-vercel-forwarded-for`, then `x-real-ip`, then only the last forwarded hop.
- The hosted pay page and the claim route now deny the request when the rate limiter backend errors, instead of letting it through. Other limited paths still fail open and log the error.
- Kit bearer auth is rate limited per IP before the key lookup, and a kit slug over 64 characters is rejected before any database call, so guessing can no longer flood `auth_failures`.
- The hosted pay page and its actions check the id and token shape before the rate limiter, so a malformed link is a plain 404 that never reaches the database. When the limiter itself is unavailable they answer with the retry notice rather than "Too many tries", which is now shown only when the caller is actually limited.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- `vercel.json` now builds from git only for `main` (`git.deploymentEnabled`, with `**` so branch names containing `/` are covered), because every PR preview was exhausting the Vercel Hobby daily deployment cap. Staging still deploys through the `staging-sync` deploy hook; ad-hoc previews come from the `vercel` CLI.
- The `staging-sync` workflow pushes to `staging` with the `merqo-staging-sync` GitHub App token instead of `GITHUB_TOKEN`, because a ruleset limits `staging` pushes to that app. The job's own permissions drop to `contents: read`.

### Fixed

- `block-no-verify.sh` no longer blocks commits made from a git worktree on a feature branch: Windows drive-letter paths (`C:\...`, `C:/...`) in the hook cwd, `cd` and `git -C` targets are normalised for Git Bash, and quoted paths containing spaces stay one token. Regression test: `bash .claude/hooks/block-no-verify.test.sh`.

## [0.5.0] - 2026-11-02

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- The public landing shows an "In build" badge with "Built, not yet tried with vendors." and every signup CTA now reads "Join the waitlist" (https://merqo.io/waitlist?kit=paykit). The dashboard and login stay reachable by direct URL.
- The landing, FAQ and footer publish no price or plan name. Pricing reads "Free during the pilot. If we start charging, you'll get at least 30 days' notice first."
- Cross-kit claims are scoped to what exists: qkit is the only kit wired to paykit. The "proven" and "live" wording, em dashes and capitalised brand names are gone from public copy, and the dashboard tour no longer mentions billing.
- `@merqo/ui` pinned to v0.36.0.

### Added

- A DOM guard test renders the real landing sections and fails on a `$`, em dash, banned word, wrong pricing line, missing badge or non-waitlist CTA.

## [0.4.2] - 2026-11-02

### Security

- `GET /api/v1/checkout/{id}` and `POST` confirm, claim and unclaim now look up and update the transaction by the calling kit's `kit_slug` as well as its id. Another kit's key gets `404`, the same as an unknown id, so it can no longer read, claim, confirm or unclaim a transaction it did not create.
- Proof screenshots are decoded with a 25 megapixel input limit and `failOn: "error"`; the image header is read first and an image with no or oversized dimensions is refused before OCR runs, so a small PNG cannot decode to gigabytes.
- `POST /api/v1/vendors/{vendor_id}/config` logs the writing kit and vendor (no payee details). No kit-to-vendor binding exists to enforce yet; that needs a design decision.

## [0.4.1] - 2026-10-30

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Migration `0027`: indexes the foreign key columns the Supabase advisor flagged as unindexed (`admin_audit.admin_id`, `feedback.vendor_id`, `refunds.created_by`). New pgTAP file `db-hygiene.test.sql` covers the indexes, RLS on every table and server-only access to `auth_failures`.

## [0.4.0] - 2026-10-29

### Added

- `ops_events` (migration `0026`): a failure log for Merqo's ops view. A payment-status callback that was sent and failed records a `payment_callback_failed` row (`ref` = transaction id, `code` = `http_<status>`, `timeout` or `network_error`). No PII: no message, name, phone or email is stored. Service role only; rows older than 30 days are purged daily by the `paykit-ops-events-purge` pg_cron job.
- `GET /api/merqo/vendor-activity` now returns `incidents` (count and last time per kind) and `recent` (the latest 10) for the last 72 hours, in the `vendorActivityPayloadSchema` shape from `@merqo/ui/contracts`. `payment_claim_stuck` is computed from claims still unconfirmed past their `expires_at`, not stored.

## [0.3.1] - 2026-10-26

### Fixed

- The second read of a payment screenshot never ran on a real upload: the hosted pay page sends a WebP, which `jimp` cannot open, so the check failed silently and PayLah history screenshots got no match. The second read now uses `sharp`, which opens WebP, and reads an enlarged (3200px), contrast-stretched copy instead of a black and white one, because a fixed cut-off did not hold up at the 1600px the pay page uploads. Tested on the same 7 real screenshots, resized to the pay page's 1600px WebP: 7 of 7 match.

### Security

- `jimp` removed, and with it `file-type` 16.5.4 (Dependabot alert: infinite loop on a malformed ASF file).

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- `.claude/skill-usage.log` is git-ignored, matching the other kits (the skill-usage hook writes it locally on every skill call).

## [0.3.0] - 2026-10-26

### Added

- Payment screenshot amount check: when the plain read finds no amount, a second read of a black and white copy (sparse-text mode) runs, accepting a dash for the point. DBS PayLah's history screen (large amount, small raised cents) read as "GD &-50" before and now matches. Tested locally on 7 real screenshots (DBS digibank, UOB, PayLah success and history, Google Pay dark): 7 of 7 match, up from 5. `jimp` 1.6.0 added for the black and white copy.

## [0.2.0] - 2026-10-24

### Security

- Nonce-based CSP (`script-src` without `unsafe-inline`) on per-request routes (`/dashboard`, `/admin`, `/mfa`, `/pay`, `/inquire`, `/auth`, `/login`, `/legal/accept`), set in `proxy.ts` from `@merqo/ui/security`. Static pages get the static policy from the same builder. The `@merqo/ui` pin moves to v0.35.0.
- `X-Robots-Tag: noindex, nofollow` and a disallow-all `robots.txt` on every non-production deployment (the pay and inquiry pages stay noindex everywhere).
- Admin pages and actions now require a verified TOTP second factor (`aal2`); a password-only admin session is redirected to the new `/mfa` page.
- Duplicate host-only auth cookies are cleared on every request instead of once behind a marker (a re-created duplicate sent vendors to /login).
- The CSP allows the Vercel toolbar origin outside production. In the nonce policy the toolbar script itself stays blocked (`strict-dynamic` ignores host allow-lists), so turn the toolbar off for preview in Vercel.
- Zod parsing for the auth callback query, the hosted pay page's id and token, and the legal-accept redirect.
- All 24 `select("*")` calls now list columns (`src/lib/columns.ts`). Only the hosted pay page reads `pay_token_hash`.
- `no-restricted-imports` keeps the service-role client to `src/lib` and `src/app/api`; every other import states why.

### Added

- CSP e2e spec and a signed-in render smoke (against a small Supabase stand-in, so it sees empty data); CI e2e serves the production build.
- `docs/security/2026-10-24-data-inventory.md`.

## [0.1.13] - 2026-10-24

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Lint config now consumes the shared `@merqo/ui/eslint` preset (`@merqo/ui` v0.35.0): comment and directive hygiene, size and complexity limits, and a ban on colour literals and the em dash in `src`. `eslint-plugin-sonarjs` 4.2.2 and `@eslint-community/eslint-plugin-eslint-comments` 4.8.1 pinned. `eslint.config.test.ts` asserts the key rules resolve to `error`. `src/lib/types.ts` (511 lines) is the only `max-lines` exception until the split-long-files task.
- Ten oversized functions split into helpers (checkout, vendor-activity, bookings and config actions, pay panel, config and profile forms). `recordPaymentAudit` and `addToLine` take an object instead of five positional arguments. The config row builder is shared between the dashboard and the API route. No behaviour change.
- Em dashes removed from user-facing copy.

## [0.1.12] - 2026-10-24

### Security

- `zod` 3.25.76 to 4.6.6 (GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized constrained collections). `z.string().uuid()` and `z.string().email()` became `z.uuid()` and `z.email()`; test fixture UUIDs are now RFC-valid because Zod 4 checks the version and variant. An override pins any transitive `zod` below 4.6.6. `invalid_type_error` became `error`; the JSON contract samples under `test/contract` use RFC-valid UUIDs.

- Dev tooling advisories: `vitest` and `@vitest/coverage-v8` to `4.1.12` (`@vitest/mocker` GHSA-qxg6-89mg-rqv8, GHSA-xp26-3454-mjgp), `vite` pinned as a direct dev dependency at the first patched version of its major (GHSA-587h-7wmj-h5pm and five more), `undici` override raised to `>=7.30.1`, `fast-uri` override raised to `>=4.2.3`. `@supabase/supabase-js` is now an exact pin instead of a caret range.

## [0.1.11] - 2026-10-24

### Added

- Booking inquiries. A vendor sets up an inquiry form on Bookings (business name, an optional `https://` link to their own booking terms with a version, on or off) and shares its public link, `/inquire/{public_id}`. The id is 16 random hex characters, so the link shows no vendor id; an unknown id and a form that is off both answer 404, and the route is `noindex` and `no-referrer`. A client gives their name, phone, an optional event date and a message, sees `@merqo/ui`'s `DataCollectionNotice`, and, when the vendor set terms, must tick "I have read and agree to {business}'s booking terms (version {v})". paykit stores the terms url, version and the time of acceptance from the form it read on the server, never from the browser. There is no marketing consent box.
- Bot protection on the public form: a hidden honeypot field and a 3 second fill-time check (a bot is told "sent" and nothing is stored), then rate limits of 5 per address per 10 minutes and 30 per form per hour through `check_rate_limit`. The form is read again on every submit, so turning it off takes effect at once.
- The vendor is alerted through merqo's `POST /api/merqo/notify-vendor` (the shared vendor Telegram bot) after the inquiry is stored. The message is plain text with no link. A failed alert never fails the submit. No new environment variable: it reuses `MERQO_BASE_URL` and `MERQO_CUSTOMER_SECRET`.
- An Inquiries table on Bookings (status "Inquiry", then "Contacted", "Converted" or "Declined") and an inquiry page with tap-to-call and WhatsApp links, mark contacted, decline and delete (for a client's erasure request). "Convert to booking" opens the new-booking dialog prefilled with the client's details; the saved booking is linked back to the inquiry on the service role, matched to the vendor on both rows. A booking converted from an inquiry shows the client's terms acknowledgment.
- Migration `0025_booking_inquiries.sql`: `inquiry_forms` and `inquiries` with RLS. A vendor cannot write `public_id`, cannot insert an inquiry, and may change only an inquiry's `status`; the public form and conversion write with the service role. Not applied by this change: the owner runs it on staging, then prod.
- shadcn `checkbox` primitive.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Bookings page copy no longer uses an em dash, and the bookings list sits under its own "Your bookings" heading below Inquiries.

### Security

- `next` and `eslint-config-next` 16.3.8 to 16.4.2. next `>=16.0.0 <=16.4.0` has two critical unauthenticated remote code execution advisories, GHSA-2464-fhr4-w9xw (Image Optimization API with SVG files) and GHSA-673q-mjm6-r5xr (`use cache` functions returning typed arrays), and a high Server Actions denial of service, GHSA-p3m5-59mp-jv5r. They failed the dependency-audit job on every open PR. `pnpm audit --prod --audit-level=high` is clean again.
- `@sentry/nextjs` 10.71.0 to 10.76.2 for GHSA-mchm-gjx6-7h55 (critical: middleware bypass through the Sentry tunnel route, `>=10.0.0-alpha.0 <10.75.2`). paykit sets no `tunnelRoute`, so the path was not reachable here; bumped to clear the audit.

### Added

- Staging: Vercel `Preview` deployments use the shared staging Supabase project, and the `staging` branch is served at `paykit-staging.merqo.io`. `docs/DEPLOY.md` gains a Staging section (paykit's `Preview` values, Deployment Protection off, the staging-first gate for PRs that add a migration). New `scripts/staging-migrate.sh` loads migrations into staging with psql (the kits share one migration history table with overlapping version numbers, so `supabase db push` cannot). `supabase/seed/staging-kit-keys.sql` registers qkit's staging key, callback and hosted-pay-page `return_origin`, and `.gitattributes` keeps `*.sh` on LF. The `staging sync` workflow keeps `staging` on `main` and triggers the Vercel deploy hook. Full setup: merqo's `docs/STAGING.md`.
- A checkout can carry the time its order is given up on. `POST /api/v1/checkout` accepts an optional `expires_at` (ISO 8601 with an offset, at most 7 days ahead; a time already past is accepted). It is stored on a new checkout only, so a replay keeps the first value, and `GET /api/v1/checkout?order_ref=` and `GET /api/v1/checkout/{id}`, with the claim, unclaim and confirm responses, now return `expires_at` (`null` when none was sent). Nothing acts on it yet and it never stops a person claiming or confirming; it is the first step of bank auto detect (`docs/superpowers/specs/2026-10-13-bank-auto-detect-design.md`, P6.2). A request without it behaves as before.
- Migration `0023_transactions_expires_at.sql`: the nullable `transactions.expires_at` column, and a backfill that gives every unpaid `qkit` transaction the 30 minute expiry qkit already applies to the order. Not applied by this change: the owner runs it by hand. The code works before it is applied as long as no kit sends `expires_at`.
- A calling kit can attach the customer's payment screenshot to a claim. `POST /api/v1/checkout/{id}/claim` accepts an optional `multipart/form-data` body with one `proof` file (JPEG, PNG or WebP, at most 1 MB, checked by its bytes). paykit stores it in its own private bucket before the claim commits; if it cannot be stored the claim is refused with 503 and nothing changes. A claim with no body answers as before.
- `GET /api/v1/checkout/{id}/evidence` returns a link to that screenshot, valid for 300 seconds, and two signals for a person to weigh: `duplicate_of`, another transaction of the same vendor in any kit that carries the same file, and `amount_match`, whether the transaction's amount was read in the screenshot (`null` when it has not been, or could not be, read).
- The amount is read on paykit's server with Tesseract, after the claim's response has gone out, so it never slows or decides a claim. It adds five dependencies (`tesseract.js`, `tesseract.js-core`, `bmp-js`, `zlibjs`, `wasm-feature-detect`, all pinned) and a 3 MB English language file under `ocr-data/`, so nothing is fetched at run time.
- Migration `0022_payment_evidence.sql`: the private bucket `paykit-payment-proofs`, its read policy, and the `payment_evidence` table. A vendor can read their own evidence; only the service role writes. Not applied by this change: the owner runs it by hand.

- A public pay page, `/pay/{transaction_id}?k=<token>`, that a calling kit sends its customer to. It shows the amount, a title the kit chose and the payment code (a PayNow QR with "Save QR image", the vendor's own QR image, or a payment link), takes the payment screenshot and the "I've paid" claim, and sends the customer back to the kit. It needs no sign-in: the token in the link is the whole authorization, paykit stores only its sha256, and a missing, malformed or wrong token, an unknown id and a transaction with no pay page all answer the same 404. Views, status polls and claims are rate limited per address and per token. The page carries `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`, and shows no vendor id, order reference or kit name.
- `POST /api/v1/checkout` accepts optional `return_url` and `title`. With a `return_url` on the calling kit's registered origin it answers a `pay_url` for that page; each such request replaces the transaction's earlier pay link. The origin is compared as a parsed origin, so `https://qkit.merqo.io.evil.com` and `https://qkit.merqo.io@evil.com` are refused. Every answer now also carries the transaction's `status`. A request without `return_url` answers as before, plus `status`, and writes nothing about a pay page.
- Migration `0024_hosted_pay_page.sql`: `pay_token_hash`, `return_url` and `pay_title` on `transactions`, and `return_origin` on `kit_api_keys`. Not applied by this change: the owner runs it by hand, and sets `return_origin` for each kit that will use the page.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- The family footer now also ends every dashboard page, at the bottom of a short page and left out of print, without the sign-in link a signed-in vendor does not need. It moved from `src/components/landing/footer.tsx` to `src/components/site-footer.tsx` as `SiteFooter({ showSignIn })`, the same shape printkit uses; the landing page and `/about` show it as before.
- The plan page compares Free and Pro side by side (price, unlimited transactions, revenue stats, refund tracking) with `@merqo/ui`'s `PlanComparisonTable`, the table qkit and loopkit use, instead of listing only the current plan's features. `resolvePlanView` returns `comparisonRows` in place of `features`.
- Every page has its own browser-tab title ("Transactions | Paykit", "Sign in | Paykit" and so on) through a `%s | Paykit` template on the root layout. The landing page keeps "Paykit | Vendor Payments", and the pay page's "Pay | Paykit" is unchanged.
- Internal: the claim moved out of its route into `claimTransaction` (`src/lib/claim.ts`), which the claim endpoint and the pay page both call, so storing the screenshot first, the audit row, the amount check and the callback cannot drift apart. The claim endpoint answers exactly as before. The OCR files are also traced into the pay page's function.

### Fixed

- An unknown address shows a branded "Page not found" card with a way back home, instead of Next.js's bare 404.
- `@merqo/ui` pinned to v0.34.1. Its `BackButton` dropped its button styling without a `LinkComponent`, so the plan and profile pages' "Dashboard" button showed the arrow stacked above the label.
- The test suite and the pre-push hook pass on a Windows checkout again. `scripts/create-kit-key.mjs` was checked out with a CRLF after its shebang line, which Vitest cannot load; `.gitattributes` now keeps `scripts/*.mjs` on LF.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Internal: the AI harness follows templateCentral 6.0.4. Hook commands no
  longer depend on the shell's current directory, the end-of-turn test run
  is skipped when nothing changed, the guard against skipping git hooks
  closes six gaps and reads the branch of the directory a command runs in
  (so commits from a git worktree are not blocked by the main checkout's
  branch), and the pull-request doc gates fail when the base branch is
  missing. See the dated entry in `AGENTS.md`.
- Pin `@merqo/ui` to commit `7b386558af36a1cbf008a9b4c4073c07ffc105ba` (tag `v0.34.2`) with matching build permission. Signing out from the dashboard account menu no longer flashes "NEXT_REDIRECT" under the Sign out item: `signOutAction` ends in `redirect("/login")`, and the shared menu now treats that throw as navigation, so the item keeps reading "Signing out…" until the login page loads. `v0.33.0` and `v0.34.0` add `DataCollectionNotice`, which this kit does not use.
- Pin `@merqo/ui` to commit `9b202ba529dfd8fecbcbb9a2cc9f37efba4bd7d4` (tag `v0.32.3`) with matching build permission. Long info tooltips now wrap inside the screen instead of staying on one line that runs off a phone, and tests that import `@merqo/ui` no longer load about 3,400 Simple Icons modules. No tooltip here was long enough to run off the screen.
- Pin `@merqo/ui` to commit `a8063218e5954bef35242550070606628d79375a` (tag `v0.32.2`) with matching build permission. Every info icon now takes taps through a transparent 44px touch area on touch devices; the icon is drawn as before and nothing moves. Here that is the transaction status info icon, which was a 16px target.
- Drop the leftover `allowBuilds` entry for the previous `@merqo/ui` commit, so build permission names only the pinned source URL.
- Pin `@merqo/ui` to commit `cb9dd39ab56d6bc2030d30edb7474ee8ebf60820` (tag `v0.32.1`) with matching build permission. From this revision, `Section` title tooltips and default-mode `InfoTooltip`s open on a tap as well as on hover and keyboard focus. Nothing changes for vendors here: the transaction status info icon already opens on a tap.
- Reuse money conversion, radio cards, shared statistics and branding; remove six unused UI primitives and correct stale documentation.

### Security

- Adopt the immutable audited shared UI commit for upload lifecycle, storage URL validation and safe money parsing fixes; constrain its build permission to the locked source URL.

- Cap cumulative refunds at the confirmed payment amount in Postgres, serialize concurrent writes, and preserve refund identity and attribution.

- Restrict the rate limiter to trusted service callers, validate bounded parameters, and remove remaining destructive and schema privileges from audit writers.

### Added

- The payment setup page accepts `return_to` and, after a save, shows a "Back to your booth" link to it. Another Merqo app can now send a vendor here to enter payment details and get them back. Only an https address on `merqo.io` or one of its subdomains is ever shown; any other value is ignored.
- Payment-status callback: after a claim, unclaim or confirm commits, paykit
  posts `{ order_ref, transaction_id, status }` to the callback address of the
  kit that owns the transaction. A kit with no callback configured gets none,
  and a slow or failing callback never changes the request's answer. Needs
  migration `0021` (two nullable columns on `kit_api_keys`).
- `GET /api/v1/checkout?order_ref=`: a calling kit can find its own
  transaction for an order without creating a checkout. It returns the status, the owning `vendor_id` and the stored checkout view.
- Playwright end-to-end smoke tests (`e2e/`, `pnpm test:e2e`): a public smoke spec and a signed-out auth-guard spec, run in CI as `e2e (public smoke)` against `pnpm dev` with dummy Supabase values. The job name and baseline match qkit, loopkit and merqo, so every kit can require the same check. `@playwright/test` is pinned to `1.61.1`.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- The repository moved from the `cljiahao` GitHub account to the `merqo-io` organization. `@merqo/ui` now installs from `github:merqo-io/merqo-ui` at the same tag, with the lockfile and tarball URLs updated to match.
- The `secret scan (gitleaks)` CI job runs the pinned gitleaks release binary, verified against the release checksum, instead of `gitleaks-action`. The action is free only for personal-account repos and needs a paid license on organization-owned ones, so every run failed after the move to `merqo-io`. It scans the PR commits, or the pushed range on `main`.

### Fixed

- The UEN field now accepts only a UEN (9 or 10 characters ending in a check
  letter), optionally followed by the 3-character suffix PayNow Corporate
  allows, so an 8-digit mobile number can no longer be saved as a UEN.

- Improve small brand-text and input-boundary contrast in both themes while preserving primary button fills and decorative separators.

- Kit-key provisioning refuses duplicate slugs; replacing a live key now requires an explicit --rotate command.
- Preserve saved bookings after deposit checkout failures and provide a scoped recovery action; prepared migration0016 validates atomic linking and reconciles confirmed payments. Checkout retries reject conflicting identities or changed payment destinations, and best-effort authentication telemetry tolerates network rejection.
- Picking a QR image in the payment config form and leaving without saving no
  longer leaves the image in storage. The uploader now uses `@merqo/ui`
  v0.32.0's `deferUpload`: the image is previewed locally and only uploaded
  when the vendor clicks Save (`commitPendingImages`). If the upload or the
  save fails, the image it uploaded is deleted again (`removeUnsavedImages` in
  `src/lib/image-upload-adapter.ts`); `saveConfigAction` writes nothing when
  it fails, so the browser can delete it safely.
- Bumped `@merqo/ui` to `v0.32.0`.
- Replacing or clearing a pointer config's QR image no longer leaves the old
  image in storage. Both writers of `vendor_payment_config.qr_image_url`, the
  dashboard config form (`saveConfigAction`) and the kit API
  (`POST /api/v1/vendors/{id}/config`, which qkit's booth Payment section
  calls), now read the previous URL and, once the write succeeds, delete the
  image it stopped referencing via the new best-effort
  `removeReplacedQrImage` in `src/lib/qr-image-cleanup.ts`. It checks both
  `vendor-images` (paykit uploads) and `booth-images` (qkit uploads), ignores
  pasted external URLs, and only ever deletes inside the vendor's own folder,
  since the kit route deletes with the service-role client.
- Replacing or removing a profile icon no longer leaves the old image in storage.
  `ImageUploader` names every upload randomly and nothing ever deleted the object
  it replaced, so each change orphaned one file. The save handler now deletes the
  previous avatar after a successful save, and deletes the fresh upload after a
  failed one, via a new best-effort `removeReplacedAvatar` in
  `src/lib/image-upload-adapter.ts`. It checks all three public avatar buckets,
  since all five apps share one signed-in user and one `avatar_url`, and ignores
  OAuth provider pictures. A failed save also now restores the previous avatar
  instead of showing one that was never saved.
- Bumped `@merqo/ui` to `v0.31.4`, which adds `storagePathFromPublicUrl`.
- Bumped `@merqo/ui` to `v0.31.3`: where a browser cannot encode WebP,
  `canvas.toBlob` silently returns a PNG, which `resizeToWebp` had
  mislabelled `image/webp`. A PNG of a photo is several times larger than a
  JPEG, so image uploads on such browsers were stored larger than intended.
  It now falls back to JPEG and labels the result truthfully.
- `resizeToWebp` on a filename with no dot returned the whole name as the
  extension (a file called `photo` gave `ext: "photo"`). Fixed upstream in
  v0.31.1 and picked up here.

- `/dashboard/plan`, `/dashboard/profile`, and `/dashboard/reports/earnings`
  no longer 500. All three are Server Components that passed a function prop
  into a `@merqo/ui` component — `LinkComponent={Link}` on `BackButton` for
  the first two, `DataTable`'s `columns[].cell`/`getRowKey` on the earnings
  report. `@merqo/ui` is client-bannered package-wide, so those props
  crossed the Server → Client boundary, which Next rejects at render.
  `BackButton`'s `LinkComponent` is optional (plain `<a>` fallback) so it's
  dropped; the earnings tables moved into a new `earnings-tables.tsx`
  `"use client"` wrapper taking plain rows and building its own columns,
  mirroring `admin/vendors/vendors-table.tsx`. Same root cause as qkit's
  own production outage.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Bumped `@merqo/ui` to `v0.31.2`. v0.31.0 replaced the package-wide
  `"use client"` banner with per-module directives, so a plain-data export
  is a real value inside a Server Component rather than an opaque
  client-reference stub — the root cause of the 2026-09-18 RSC crashes.
- Adopted four primitives promoted into `@merqo/ui` v0.31.0, deleting the
  paykit copies: `safeRedirectPath` and `resizeToWebp` (were
  `src/lib/safe-redirect.ts` / `image-resize.ts`), `BackToTop` (was
  `src/components/landing/back-to-top.tsx`) and `GoogleMark` (was
  `src/app/login/google-mark.tsx`).
- The bookings and transactions tables now render through `@merqo/ui`'s
  shared `DataTable` instead of a local shadcn `Table`, joining the earnings
  and admin-vendors tables. Both became `"use client"` modules, since
  `columns[].cell` and `getRowKey` are functions that cannot cross the
  Server → Client boundary. The Pro-only Refund column is now appended to
  the column list rather than conditionally rendered per cell, so a Free
  vendor's table has no empty trailing column.
- Social-link fields now use `@merqo/ui`'s `SOCIAL_LINK_FIELDS`/
  `SocialLinksFields` instead of a paykit-local copy. paykit had kept plain
  lucide glyphs specifically to avoid taking on
  `@icons-pack/react-simple-icons`; the shared package carries that
  dependency itself, so the reason no longer holds. Visible change: the
  social inputs show real brand marks, matching the other four repos. Props
  are identical, so only the import moved.

- The booking detail page's deposit/balance QR codes now render through
  `@merqo/ui`'s shared `qrSvg` instead of a `"use client"` wrapper around
  `react-qr-code`. The page generates the markup server-side and passes it
  down as a plain string, so `react-qr-code` no longer ships to the browser
  on this route and `qr-code-view.tsx` is deleted. `react-qr-code` stays a
  dependency: `qrSvg` is async and server-only, so it cannot replace the QR
  in `dashboard/config/payment-config-form.tsx`, whose preview payload is
  derived live from form state. See `../merqo-ui/docs/usage-matrix.md`.

### Note

- The deposit/balance/refund amount fields in the bookings dialogs keep
  their raw `type="number"` inputs rather than adopting `MoneyInput`, for
  the same reason stockkit's unit-cost fields do: they parse and validate
  on submit, and `MoneyInput` is cents-based with commit-on-blur.

## [0.1.10] - 2026-09-16

### Fixed

- `/legal/terms` now shows only paykit's own Annex schedule, not every
  sibling kit's, via `@merqo/ui`'s new per-kit `getLegalDocSource`/
  `LegalDocument` scoping. `legal/accept/actions.ts`'s recorded
  `doc_sha256` now hashes that same scoped content.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Bumped `@merqo/ui` to `v0.30.0`.

## [0.1.9] - 2026-09-16

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- `BackButton`, `ElevatedCard`, and the landing `Footer` now come from
  `@merqo/ui` (bumped to v0.29.1) instead of a paykit-local copy — each
  was confirmed byte-for-byte or structurally identical to qkit's/
  loopkit's copies before promoting. `SOCIAL_LINK_FIELDS`/
  `SocialLinksFields` stay local: paykit's own version deliberately uses
  plain lucide glyphs instead of `@merqo/ui`'s brand-mark icons (a real,
  documented design choice, not drift), so it wasn't migrated.

### Fixed

- Bumped `@merqo/ui` to `v0.26.0` and switched `legal-gate.ts`/`legal/accept/
actions.ts` to import `LEGAL_VERSIONS`/`getLegalDocSource`/`isLegalCurrent`
  from its new `@merqo/ui/legal` subpath instead of the package root. Those
  are plain non-React functions, but the root export is bundled under a
  package-wide `"use client"` banner — calling them from server code (a
  Server Action, the server-only legal gate) threw "Attempted to call X()
  from the server but X is on the client". The gate's own fail-closed
  try/catch silently swallowed this, redirecting every vendor to
  `/legal/accept` instead of surfacing the real error.
- `merqoBaseUrl()`'s hardcoded fallback (`legal-gate.ts`, `legal/accept/
actions.ts`) pointed at `https://merqo-sg.vercel.app`, a stale host that
  404s on every route including `/`. Confirmed by direct curl that merqo's
  real production host is `https://www.merqo.io` (serves
  `/api/merqo/legal-accept`, `/api/merqo/legal-status`, and
  `/api/merqo/customer-connect-token` as expected). `MERQO_BASE_URL` was
  never set as an explicit Vercel env override on any kit, so this fallback
  has been hitting a dead host in production the whole time, not just for
  legal-accept but for any other kit-to-merqo call sharing the same
  fallback pattern. Fixed the literal here; the primary fix is still
  setting `MERQO_BASE_URL` explicitly in Vercel, this is defense-in-depth.

## [0.1.8] - 2026-09-09

### Security

- Adopt the immutable audited shared UI commit for upload lifecycle, storage URL validation and safe money parsing fixes; constrain its build permission to the locked source URL.

- Bumped `vitest` and `@vitest/coverage-v8` to `4.1.11` (from `3.2.6`).
  Clears GHSA-82fw-gwwq-j7x9 (`@vitest/mocker` path traversal / arbitrary
  file read, patched only in `4.1.11`). Also `fast-uri` to `4.1.4`, the `qs`
  override to `>=6.16.0`, and `baseline-browser-mapping` to `2.11.21`,
  clearing four high and three moderate advisories reaching in through
  `@stryker-mutator` and `@sentry/nextjs`. The dependency audit is now clean
  at every level. No test or config changes were needed for vitest 4.

## [0.1.7] - 2026-09-09

### Security

- Adopt the immutable audited shared UI commit for upload lifecycle, storage URL validation and safe money parsing fixes; constrain its build permission to the locked source URL.

- Bumped `next` to `16.3.4` (`eslint-config-next` to match) and refreshed
  `browserslist` to `4.28.9`. Clears two critical Next.js RCE advisories
  (GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4), a high `sharp`/libheif
  advisory (`sharp` resolves to `0.35.4` via next), and two high
  `browserslist` advisories (GHSA-73wf-gq98-2v4g).
- Dropped `output: "standalone"` from `next.config.ts`. paykit deploys only
  to Vercel, which bundles functions itself and does not use the standalone
  output, and under `next` 16.3.x that config also made Vercel's build
  finalizer look for a server trace file it no longer writes there.

## [0.1.6] - 2026-09-07

### Fixed

- The transaction status badge's claimed/confirmed hint (shipped in 0.1.5)
  used a native `title` attribute, which has no touch equivalent on any
  mobile browser — invisible to vendors checking transactions on a phone.
  Replaced with `@merqo/ui`'s `InfoTooltip` in `trigger="tap"` mode, which
  opens on tap (and still on desktop click), so the hint is actually
  reachable on the device most vendors use.

## [0.1.5] - 2026-09-07

### Added

- Transaction status badges (`claimed`/`confirmed`/`pending`) now carry a
  persistent hover hint explaining what each status means, so the
  claimed/confirmed distinction (customer says paid vs. vendor confirmed the
  money landed) doesn't rely solely on a vendor remembering the one-time
  onboarding tour.

## [0.1.4] - 2026-09-07

### Added

- The booking detail page (`/dashboard/bookings/[id]`) now shows the
  booking's own ID with a one-click copy button. Previously the only way
  to get it was reading the URL bar — a real friction point for the one
  manual step every event vendor using both qkit and paykit needs to get
  right (pasting the ID into qkit's booth settings to link the two).

## [0.1.3] - 2026-09-07

### Added

- `/about` — a public "Why Merqo" page: `@merqo/ui`'s shared
  `AboutMerqo` origin story, linked from the landing `Nav` and `Footer`.
  `@merqo/ui` bumped to `v0.25.0`: a pre-lawyer-review legal-wording pass
  (no em dashes, PDPA-accurate rights language) and a "← Back" button on
  every `/legal/*` page.

## [0.1.2] - 2026-09-06

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Dropped the required typed legal-name field from terms/privacy
  acceptance — a plain ToS/Privacy clickwrap doesn't need a signatory
  name for evidentiary strength beyond the existing acceptance record
  merqo keeps (vendor_email, auth_uid, doc_type, doc_version, ip,
  user_agent, timestamp). `@merqo/ui` bumped to `v0.24.0`
  (`TermsAcceptanceCheckbox` no longer takes `legalName`/
  `onLegalNameChange`).

### Added

- Legal-document gate. `/legal/terms` and `/legal/privacy` render the shared
  `@merqo/ui` documents (also linked from the landing footer), and a signed-in
  vendor whose accepted terms/privacy versions are behind `@merqo/ui`'s
  `LEGAL_VERSIONS` is bounced to a `/legal/accept` interstitial before any
  dashboard route renders. paykit owns no acceptance record — merqo does — so
  currency is a bearer-authed `GET /api/merqo/legal-status` call cached in a
  new `legal_check_state` TTL table (migration `0015`, 5 min, mirroring
  merqo's `vendor_sync_state`), and acceptance is two idempotent
  `POST /api/merqo/legal-accept` calls (one per doc, each hashed via
  `getLegalDocSource`). The gate fails closed: an unreachable merqo or an
  unset `MERQO_CUSTOMER_SECRET` routes the vendor to `/legal/accept` rather
  than past the gate. This is paykit's first kit-to-merqo outbound HTTP call
  (`MERQO_BASE_URL`/`MERQO_CUSTOMER_SECRET` are new env vars — every existing
  merqo-facing secret here gates the opposite, inbound, direction).
  `@merqo/ui` bumped to `v0.23.2` — `acceptLegalTerms` now forwards the
  vendor's submitted `legal_name` and their real `ip`/`user_agent` (read via
  `headers()`) in both `legal-accept` POST bodies, matching merqo's
  now-required `legal_name` field. (`legal_name` was dropped again later in this
  release, see Changed above.)

### Fixed

- `/admin/vendors` returned a 500 ("Functions cannot be passed directly to
  Client Components") — `page.tsx` (a Server Component) rendered `@merqo/ui`'s
  all-`"use client"` `DataTable` directly, passing it the module-level
  `columns` array's `cell` callbacks and a `getRowKey` function. Extracted
  the `DataTable` render into a new `"use client"` `VendorsTable` wrapper
  (`src/app/admin/vendors/vendors-table.tsx`), mirroring the existing
  `activity-section.tsx` pattern; `page.tsx` keeps `requireAdmin()` + the
  data fetch and renders `<VendorsTable rows={…} />`. Not caught by
  `next build` since the route is dynamic (`revalidate = 0`).

## [0.1.1] - 2026-08-27

### Added

- `GET /api/merqo/vendor-activity?email=…` — merqo hub's per-vendor detail
  lookup backing `/admin/vendors/[email]`'s paykit card, generalizing the
  existing `vendor-status` email-lookup convention into a richer
  `{active, plan, status, metrics, lastActivityAt}` payload. `status`
  reuses `src/lib/vendor-health.ts`'s existing triage classification
  (`vendorStatus`) rather than a second rule, and the trailing-30d
  transaction/volume/refund-rate `metrics` rows are computed from the
  exact same `confirmed_at ?? created_at` windowing that classification
  already uses, so the two never disagree. A vendor absent from
  `auth.users` entirely 404s; a known vendor with no
  `vendor_payment_config` row gets a 200 with `active: false`. See
  `docs/business/2026-08-26-cross-kit-vendor-activity-design.md` for the
  shared cross-kit contract every kit implements.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Bumped `@merqo/ui` to v0.22.0 and migrated the earnings report's
  monthly/per-booking tables and the admin vendors table onto its new
  shared `DataTable` component, replacing a hand-rolled `<table>` and the
  shadcn `Table` primitives respectively — same columns, cell content, and
  empty-state copy, rendering-mechanism swap only.

### Added

- Per-vendor triage status on the admin Vendors table (`attention`/`stuck`/
  `quiet`/`new`/`healthy`, most-urgent first) — `src/lib/vendor-health.ts`
  adapts qkit's own `admin-vendor-health.ts` status vocabulary/rank
  convention to paykit's own signals: a refund-rate anomaly in the trailing
  30 days (≥3 refunds, or >20% of confirmed transactions refunded once
  there's a ≥5-transaction sample), whether a payment config has ever
  produced a confirmed transaction, and confirmed-transaction recency.
  Rendered via `@merqo/ui`'s shared `StatusBadge` (bumped `@merqo/ui` to a
  post-v0.21.0 commit that adds it, fixing a TS2742 declaration-emit issue
  the tagged v0.21.0 release hits under some `node_modules` layouts).
- Refund count/volume (trailing 30 days) and windowed 7d/30d trend deltas
  on the admin Overview's confirmed-transaction/-volume stats — this page
  previously had no delta anywhere, unlike every sibling kit's Overview.
- `paykit.auth_failures` (migration 0014): every failed `verifyKitAuth`
  call now appends a best-effort row (`kit_slug` when resolvable, `reason`,
  `ip`, never the secret) instead of only a `console.warn` — a leaked or
  misbehaving kit secret previously left zero durable trail. Surfaced on
  the admin Overview's new Security stat block alongside rate-limit
  pressure (`paykit.rate_limits` windows at or above the shared per-route
  limit, grouped by `kit_slug`, trailing 24h).
- `POST /api/merqo/vendor-provision` now logs a `paykit.admin_audit` row via
  `recordAudit()` before responding (`action: "merqo_vendor_provision"`,
  `admin_id`/`target_id` both the vendor's own id, `detail.actor:
"merqo_system"`) — closes a gap where merqo-initiated vendor provisioning
  went completely unlogged, matching loopkit's existing sentinel convention
  for a merqo-attributed action with no real signed-in admin behind it.
- Admin `/admin/activity` tab rendering `admin_audit` via `@merqo/ui`'s
  shared `AuditLogTable` — the reference `recordAudit()` implementation had
  no viewer of its own until now.
- `GET /api/v1/bookings/{booking_id}` — read-only booking status (deposit/
  balance amounts, event date, and whether each linked transaction is
  confirmed), bearer-kit-auth same as the existing vendor-config route.
  Lets a calling kit (starting with qkit) show a booking's live paykit
  status inline on its own dashboard, once a vendor pastes their own
  `paykit_booking_id` into that kit's booth settings.
- `GET /api/merqo/metrics` — merqo hub's cross-kit health/revenue dashboard
  polls this the same way it already does for qkit and loopkit; paykit had
  no implementation until now, so it silently never appeared there. Maps
  paykit's `vendor_payment_config`/`transactions` domain onto the shared
  payload shape (`src/lib/metrics.ts` documents every field's mapping);
  `pending_upgrade_requests` is always `0` since paykit has no local
  upgrade-requests table (upgrade asks file into `merqo.support_messages`
  instead, a cross-schema table this kit can't query directly).

- A printable booking summary (`bookings/[id]`'s new `PrintBookingButton`,
  `window.print()`) — customer/event/deposit/balance/transaction details
  only, action buttons hidden via `print:hidden`. No new table, no invoice
  numbering, no email-send infra — a view over data already there.

- Onboarding tour steps for Bookings and Earnings (`tour-steps.ts`) — both
  live nav items had no tour coverage at all since they shipped, so a new
  vendor never learned they existed. No nav changes needed; the anchors
  already existed via `tourAnchor`'s URL-derived `data-tour` id.

- `kit_api_keys.last_used_at` (migration 0013), touched on every
  successful bearer-secret auth. Closes a real gap: rotating a calling
  kit's secret had no way to confirm the new one was actually picked up,
  or that a stale/never-deployed row was safe to clean up. New
  `docs/SECRET_ROTATION.md` documents today's real rotation process
  honestly — a hard cutover, no dual-secret grace window exists.

- Server-side error tracking (`src/instrumentation.ts`, `@sentry/nextjs`),
  activating only when `SENTRY_DSN` is set — safe to leave unset in
  dev/preview, the SDK no-ops with no dsn. No dependency on today's
  outage/error data being centrally visible before this.

- Logging on every failed bearer-secret auth attempt (`kit-auth.ts`'s
  `verifyKitAuth`): a missing/malformed header, an unknown `kit_slug`, or a
  secret mismatch each now log a warning with the `kit_slug` when
  resolvable — never the secret itself. Previously silent, so a
  probing/brute-force pattern against the bearer scheme would have gone
  unnoticed.

- Rate limiting on the bearer-secret `/api/v1/*` surface (`paykit.rate_limits`,
  migration 0012, ported from qkit's own DB-backed fixed-window limiter):
  checkout/claim/confirm/unclaim each cap at 60 requests/60s per
  `kit_slug`+IP, closing a real gap — a leaked or misbehaving kit secret
  could previously hammer any endpoint unbounded. Fails open on limiter
  errors, same as qkit's own.

- Payment-lifecycle audit trail (`paykit.payment_audit`, migration 0011):
  every real state transition on the bearer-secret checkout API — checkout
  created, claimed, confirmed, unclaimed — now writes an immutable,
  kit-attributed row, closing the gap where the entire payment lifecycle
  had no record beyond `transactions.status` (a single column, overwritten
  in place, previously fully mutable by the service-role client). A
  no-op/idempotent request (already-claimed, lost a race, etc.) writes
  nothing. Kept as its own table rather than overloading `admin_audit`'s
  human-actor (`admin_id not null`) semantics, since every writer here is a
  bearer-secret-authenticated kit, never a signed-in session.

- Earnings report (`/dashboard/reports/earnings`, free for every vendor):
  accrual-aware yearly revenue, tagged by a linked booking's `event_date`
  rather than claim/confirm date, with a monthly breakdown, a per-booking
  line table, and CSV export. Revenue only, never a computed profit figure
  or a Form-B-ready submission — paykit never sees a vendor's own costs.

- Bookings: `createBookingAction`/`createBalanceCheckoutAction` now log to
  the admin audit trail on success (`create_booking`/
  `create_balance_checkout`) — paykit already logged `set_vendor_plan`/
  `set_pricing`/`cancel_booking`/`record_refund`, this closes the two real
  gaps. The bearer-secret claim/confirm/unclaim routes stay out of scope —
  they have no `auth.users` actor to attribute a row to.

- Bookings: a booking can now be rescheduled (`rescheduleBookingAction` —
  updates `event_date`/`balance_due_date` directly, deposit already paid
  stays counted, no new booking status) and cancelling one can optionally
  file a refund against its confirmed deposit or balance transaction
  (reuses the existing Pro-gated `refunds` ledger, not a new mechanism).

### Fixed

- `cancelBookingAction` silently no-op'd on a non-owned or stale booking id
  (RLS filters the `UPDATE` to zero rows, which returns `error: null`) but
  still logged a `cancel_booking` audit row claiming success. Now reads the
  booking first under RLS and returns "not found" instead of logging a
  cancellation that never happened.

- Bookings: deposit-now, balance-later checkout for event-cart vendors
  (weddings, private events), instead of a one-shot transaction. A new
  `bookings` table links up to two `transactions` rows (deposit, then
  later balance) by id; a Postgres trigger keeps `bookings.status`
  (`pending_deposit`→`deposit_paid`→`fully_paid`, or `cancelled`) correct
  off those transactions' own `confirmed` state, regardless of which path
  confirmed them. New `/dashboard/bookings` list + detail pages: a
  creation dialog, a "Create balance checkout" action once the deposit
  exists, cancel, and a "balance due soon/overdue" badge (dashboard-only —
  this repo has no cron/notification infra, so it's not a push).
- Dark mode is now actually reachable: a manual Light/Dark/System control
  in the dashboard account menu, via bumping `@merqo/ui` to v0.18.0
  (its `AccountMenu` gained a built-in theme control) and wrapping
  `src/app/layout.tsx` in `next-themes`' `ThemeProvider`. `globals.css`'s
  `.dark` block already existed but had no code path applying the `.dark`
  class, so it was fully unwired until now.

### Fixed

- Cards were visually indistinguishable from the page background in both
  light and dark mode — the Banknote Engrave rebrand set `--card`/
  `--popover` to the exact same OKLCH value as `--background`. Restored a
  distinct card treatment in both modes (`src/app/globals.css`); a
  follow-up pass pushed the delta further after the first one still read
  as too subtle at a glance, and a second follow-up brightened the
  dark-mode card a bit more on top of that.
- The favicon/apple-touch-icon (`src/lib/brand-icon.tsx`) still rendered
  the old "Signal & Mint" hex after the Banknote Engrave rebrand — a
  real visible bug, not just stale docs.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Onboarding tour copy: no more em dashes, and two new steps
  (Transactions, Stats) covering ground the tour skipped before. The
  first step now shows an example transaction preview.
- Bumped `@merqo/ui` to v0.21.1: `TransactionStatusBadge` now renders
  through the new shared `StatusBadge` (dot + uppercase bordered-pill,
  extracted from qkit's own `OrderStatusBadge`) instead of wrapping
  shadcn's `Badge` with a variant + one-off className. Every `TxStatus`
  value now gets an explicit `{label, className}` entry in the
  `text-{token} border-{token}/35 bg-{token}/12` pattern — `claimed` keeps
  its brand mint accent, `pending` uses the neutral `secondary` token,
  `confirmed` uses `primary`. Labels are unchanged (raw lowercase status
  strings). (v0.21.0 itself never got its git tag cut and its `StatusBadge`
  export failed a fresh install's declaration build — v0.21.1 is the fix,
  see `cljiahao/merqo-ui#19`.)
- Bumped `@merqo/ui` to v0.20.0: the admin overview's `Stat` tile now wraps
  the new shared `StatTile` content instead of a fully local
  implementation — no visible change, paykit's own `ElevatedCard` shell is
  unchanged.
- Bumped `@merqo/ui` to v0.19.0: the account menu's theme control now sits
  behind a collapsed "Theme · {current}" submenu instead of three
  always-expanded radio options.
- "Banknote Engrave" theme's secondary color is now a warm grey instead of
  steel-blue — it read too close to the primary's own teal-green hue.
- The onboarding tour's "example transaction" preview now renders the real
  `TransactionStatusBadge` component instead of a hand-copied color/label
  (new `transaction-status-badge.tsx`, extracted from `transaction-table.tsx`).
- Fixed the spec-doc link this added to `src/components/README.md` — was
  two directory levels short of the workspace root.

### Added

- Widened `admin_audit` coverage: a vendor's own refund (`issueRefundAction`)
  is now recorded, not just admin-console actions. New migration revokes
  `UPDATE`/`DELETE` on `admin_audit` from `service_role` (kept to
  `SELECT`/`INSERT`), closing a real tampering gap at zero functional cost.
  Retention (5 years, matching IRAS) now stated in `AGENTS.md`.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Brand theme: `globals.css`'s color tokens replaced with "Banknote
  Engrave" (engraved teal-green primary, steel-blue secondary), light
  and dark, across the full shadcn token set. Purely cosmetic — no
  component/behavior change.

### Fixed

- Bumped `@merqo/ui` to v0.14.1 — the kit-switcher (account menu's
  "Switch products") was sending vendors to a kit's `-sg.vercel.app`
  deployment host instead of its real `<kit>.merqo.io` domain, a
  different host from the shared-session cookie's `.merqo.io` scope —
  bouncing a switching vendor into a login loop instead of a live
  session.

### Added

- "Switch products" submenu in the dashboard account menu, letting a
  signed-in vendor jump to another live sibling kit's dashboard (qkit,
  loopkit, stockkit) — SSO via the shared `.merqo.io` cookie already signs
  them in there, this just adds the in-product navigation link. Bumped
  `@merqo/ui` to v0.13.0 for the new `switchKits` prop on
  `DashboardNav`/`AccountMenu`. Static v1 list, no new API call.
- Admin-tunable Pro pricing: a single-row `paykit.pricing` table, a `setPricing` admin action, and `@merqo/ui`'s new `PricingForm` wired into `/admin` let an admin change the Pro price live, no redeploy needed, seeded at $4.99/mo (up from the hardcoded $12/mo `PRO_PRICE` constant). Every price call site (plan page, dashboard nudge, landing copy) now reads the live price instead of a hardcoded string. In the same change, revenue stats become free for every vendor (previously Pro-gated) and refund tracking becomes Pro's one remaining gate. See `docs/superpowers/specs/2026-08-15-paykit-admin-pricing-design.md` and `docs/superpowers/specs/2026-08-15-paykit-pro-simplification-design.md`.
- BYO payment preset picker on the `pointer` config form
  (`src/app/dashboard/config/pointer-presets.ts`): four cards (Stripe
  Payment Link, HitPay Payment Link, PayLah! QR, Other/Custom), each
  with tailored "where to find this" instructions; Stripe and HitPay
  additionally get a soft, non-blocking warning if the pasted URL
  doesn't look like their expected link shape. UI/copy only — no new
  `vendor_payment_config` column, no PSP integration, free tier always.
  See `docs/superpowers/specs/2026-08-14-paykit-byo-preset-directory-design.md`.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Bumped `@merqo/ui` to v0.14.0 and switched the dashboard nav's
  `switchKits` prop to the new `getSwitchKits("paykit")` helper, replacing
  the locally hardcoded sibling-kit array. `@merqo/ui` now owns the
  canonical kit family list (`KIT_FAMILY`), so adding a future kit only
  requires updating `@merqo/ui`, not every kit's own `DashboardNav`
  wrapper. No behavior change — same three sibling kits, same URLs.
- Display font switched from Space Grotesk to Fraunces (the shared
  family display face — see
  `docs/business/2026-08-13-typography-family-standard.md`). qkit
  already used Fraunces; this brings paykit in line with the rest of the
  family now that cross-kit SSO means vendors move between kits under
  one identity, so a per-kit display face reads as a seam rather than a
  feature. Body (Inter) and mono (JetBrains Mono) fonts are unchanged.
  The brand-icon mark's font fallback also switched from the system
  sans-serif stack to the Georgia serif stand-in, matching Fraunces
  being a serif.
- Checkout now goes through a pluggable `PaymentProvider` seam
  (`src/lib/payments/provider.ts`) instead of calling the EMVCo/pointer
  builder (`renderCheckout`) directly. No behavior change today — the
  only registered provider is `direct`, which wraps the existing builder
  unchanged — but wiring in a future real payment gateway becomes a
  `PAYKIT_PROVIDER` config value plus one new provider implementation,
  not a route rewrite.

### Fixed

- `saveConfigAction` (`/dashboard/config`) used `.upsert()`, whose
  `ON CONFLICT DO UPDATE` path requires table-level `UPDATE` privilege
  regardless of column-level grants — but `vendor_payment_config`'s
  `UPDATE` grant is deliberately column-scoped to exclude `plan` (see
  `0001_paykit_core.sql`, so a vendor can't self-escalate to Pro). The
  result: every payment-config save failed with a silent "Could not
  save. Try again." — the core setup flow was completely broken for both
  first-time and repeat saves. Replaced the upsert with an explicit
  select-then-insert-or-update, which respects the same column grants
  as every other write in the app; no grant was widened.
- The revenue chart (`/dashboard/stats`) had no tooltip — hovering a bar
  showed nothing, so a vendor could only eyeball a day's revenue against
  the gridlines. Added a `recharts` `Tooltip` with a custom, card-styled
  content component showing the exact date, amount, and transaction count.
- The free-plan Stats page's "upgrade to see aggregated revenue…" copy
  had no way to act on it — "upgrade" was plain text, not a link. It now
  links to `/dashboard/plan`, matching the linked pattern already used in
  the dashboard home Pro nudge.
- Refund amount was entered in raw cents ("450" for $4.50) while
  every other money value in the app displays as SGD dollars — real
  error risk on an action that writes a refund ledger row. The
  refund dialog now takes a dollar amount and converts to cents
  before submit.
- `issueRefundAction` never revalidated the transactions page after
  inserting a refund, so the table kept showing the pre-refund state until
  a manual reload despite the toast confirming success. The refund dialog
  also stayed open with the submitted values still populated, inviting an
  accidental duplicate submit. Added `revalidatePath` and made the dialog
  close/reset on success.
- No `loading.tsx` or `error.tsx` existed anywhere in the app — navigation
  showed a blank screen until data resolved, and an unhandled throw fell
  through to Next's default unstyled error page. Added branded boundaries
  at the dashboard segment and root level.
- The revenue chart had no accessible name for screen readers. Added
  `role="img"`/`aria-label` and an sr-only data table.
- `GET /api/v1/vendors/{vendor_id}/config` now returns the full editable
  `vendor_payment_config` row (`kind`, `payee_name`, `uen`, `mobile`,
  `label`, `url`, `qr_image_url`) alongside the existing `has_config`/
  `display_name` summary fields, instead of the summary alone. Closes the
  gap where a calling kit's own "quick add PayNow details" edit form (e.g.
  qkit's) had every text field start blank when a vendor re-opened payment
  settings, since the kit had no way to read back what was already saved.
- Dashboard onboarding tour re-triggered on every visit to `/dashboard`
  despite #23's "stamp on start, not finish" fix. Root cause: that fix's
  mark-seen write is fire-and-forget from the client
  (`dashboard-tour.tsx`'s `onFirstSeen`), and the tour's own second step
  spotlights the real "Payment setup" nav link — which `@merqo/ui`'s
  `DashboardNav` renders as a plain `<a>` tag, not `next/link` — so
  clicking it (as the tour invites) triggers a hard page navigation that
  can abort the write before it lands, leaving `tour_seen_at` unset.
  `src/app/dashboard/page.tsx` now also stamps `tour_seen_at`
  synchronously during its own server render whenever it's unset — a
  write that lands before the response is even sent, immune to any
  client-side navigation race. `tour-actions.ts`'s `markTourSeen` is
  refactored to share the upsert (`stampTourSeen`) with `page.tsx` instead
  of duplicating it.

### Added

- `POST /api/v1/vendors/{vendor_id}/config` — kit-auth (bearer-secret,
  `verifyKitAuth`) service-role upsert of a vendor's
  `vendor_payment_config` on behalf of a calling kit, reusing
  `vendorPaymentConfigInputSchema` (paynow|pointer) for validation and
  returning the same summary shape as the existing `GET` route (`has_config`/
  `display_name`, plus the full config fields as of the fix above). First
  piece of the qkit→paykit checkout cutover: qkit was
  minted a `kit_api_keys` bearer secret so it can build a lightweight
  "quick add PayNow details" UI inside its own dashboard instead of
  redirecting to paykit's dashboard.
- `POST /api/v1/checkout/{id}/unclaim` — reverts a `claimed` transaction
  back to `pending` (undoes an accidental "I've paid" tap). Idempotent and
  provably safe: a `confirmed` transaction is never reverted — the
  `.eq("status", "claimed")` update guard means the DB simply matches
  nothing and the endpoint echoes the unchanged `confirmed` status back,
  same idempotent-no-error convention `claim`/`confirm` already use.
  Restores a capability qkit lost when it cut over from its own local
  `unclaimPayment` to paykit's HTTP API.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Design pass from a completed frontend-design/impeccable critique:
  claimed transactions now have a distinct visual state instead of
  looking identical to pending ones; dashboard home gained a
  payment-method summary card and a proper Pro-nudge card; the Pro
  badge and config-saved confirmation now use the brand mint token
  instead of stock Tailwind emerald; the revenue chart's bars use
  the mint accent and gained a total/count/average summary row;
  added the family's documented ink closing-CTA band (previously
  defined but unused) to the landing page; and a few smaller
  copy/consistency fixes (FAQ heading pattern, upgrade-CTA SLA note,
  softened "via qkit" checkout badge copy).
- Bumped `@merqo/ui` to v0.10.0 and wired its new optional `LinkComponent`
  prop with `next/link`'s `Link` at the `DashboardNav` call site
  (`src/app/dashboard/dashboard-nav.tsx`). `DashboardNav`/`AccountMenu`
  previously hardcoded plain `<a>` tags for internal nav links, forcing a
  full page reload on every click — the root cause PR #36 worked around
  with a server-side stamp. `DashboardNav` forwards `LinkComponent` down
  to the `AccountMenu` it composes internally, so passing it once here
  covers both; paykit has no standalone `AccountMenu` usage elsewhere.
- Bumped `@merqo/ui` to v0.9.0: `DashboardNav`'s inner row is now capped at
  `max-w-7xl`/centered (matches the content area it sits above — no code
  change needed here). `src/components/landing/nav.tsx` now composes the
  new `LandingNav` shell (sticky header, `max-w-6xl` row) instead of
  hand-rolling it; visual output is unchanged aside from the shared
  shell's own `end`-row gap (`gap-2 sm:gap-4`, replacing a fixed `gap-3`).
- Dashboard content width is now consistent across every `/dashboard`
  route: `src/app/dashboard/layout.tsx`'s `<main>` is the single
  layout-level `mx-auto w-full max-w-7xl` container (matching qkit's
  canonical dashboard width), replacing six pages that each set their own,
  different width (`max-w-lg` through `max-w-4xl`) with no shared outer
  boundary. Pages needing a narrower reading width (config's form,
  profile's two-column form, plan's card stack, stats' upsell/chart,
  transactions' table) keep an inner `mx-auto max-w-*` div, so content
  still reads at a sensible width — only the _outer_ edge, the one
  `DashboardNav` aligns to, is now consistent.
- Dashboard account chrome (nav, account menu, Feedback/Get-help sheets,
  profile-icon/QR-image uploader, onboarding tour, tooltip, and settings
  field-group shell) migrated onto the shared `@merqo/ui` v0.8.1 package
  — the same component library qkit adopted first. Local
  `FeedbackForm`/`SupportForm`/`InfoTooltip`/`Section`/`ImageUploader`/
  `tour.css` are deleted; `dashboard-nav.tsx`/`dashboard-tour.tsx`/
  `use-async-action.ts` are now thin paykit-specific wrappers around the
  shared components. No behavior, copy, schema, or payment-processing
  logic changed — UI-layer chrome only.
- Each of the six `/dashboard` page.tsx files (`page.tsx`,
  `config/page.tsx`, `plan/page.tsx`, `profile/page.tsx`,
  `stats/page.tsx`, `transactions/page.tsx`) now has a `page.dom.test.tsx`
  alongside it, following the "await the async server component, render
  its returned JSX with RTL" pattern `dashboard/layout.dom.test.tsx`
  established: session/plan/transaction lookups mocked, real branching
  (empty state, Free/Pro gating, nudge thresholds) asserted. These pages
  previously had no direct test coverage at all.

### Added

- `POST /api/v1/checkout` is now idempotent on `(kit_slug, order_ref)`: a
  retried call (e.g. after a caller-side timeout) returns the transaction
  the first call already created instead of erroring or creating a
  duplicate pending transaction (`0007_paykit_checkout_idempotency.sql`
  adds the unique constraint the route catches the violation on).
- Unit tests for `vendor-session.ts` (`getVendorSession`/`getVendorPlan`),
  the shared dashboard auth guard used by every `/dashboard` page and
  server action — previously covered only indirectly through whatever
  dashboard action tests happened to mock through it.
- A comment-hygiene enforcement layer alongside the existing static ESLint
  gate (`no-inline-comments`, `sonarjs/no-commented-code`): a feedback-only
  `PostToolUse` hook (`post-edit-comment-check.sh`), a warn-only pre-commit
  nudge (`comment-hygiene.sh`), and a CI job scoped to added lines — all
  reading the same `.claude/comment-hygiene-patterns.txt`.
- Merqo-team internal admin console (`/admin`), ported from loopkit's
  admin-console pattern: an `admins` allow-list + `admin_audit` trail
  (`0006_paykit_admin.sql`), an overview page with platform-wide stat
  tiles and a recent cross-vendor activity feed, and a vendors page
  listing every vendor with a plan toggle (`setVendorPlan`). Vendor
  identity is resolved via a new `listAllUsers` helper (paginates the
  Supabase admin API) since `vendor_payment_config.payee_name` is null
  for `kind='pointer'` rows.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- `merqo-support.ts`, `merqo-vendor-feedback.ts`, and
  `merqo-vendor-profile.ts` now delegate their `.schema("merqo").rpc(...)`
  call to a new shared `callMerqoRpc` helper (`src/lib/merqo-rpc.ts`)
  instead of each hand-writing the same generic-over-caller's-client cast;
  public function signatures unchanged.
- Landing footer rebuilt to match qkit's exact single-row layout
  (wordmark, tagline, copyright, sign-in link as flex siblings), and the
  bottom call-to-action band above it removed — qkit's landing page never
  had one.

### Fixed

- `.claude/settings.json`'s `Edit` permissions-deny list now also covers
  `.env.*.local` (it already covered the other `.env` variants), matching
  the `Read` deny list.
- `/api/merqo/vendor-status` now paginates the Supabase admin-users
  lookup via `listAllUsers` instead of the old `merqo-auth.ts#listAllAuthUsers`
  (removed), which only ever read the first 1000 auth users — a vendor
  past that ceiling silently resolved as inactive/no-plan to merqo's
  lookup.
- Dashboard onboarding tour now stamps `tour_seen_at` as soon as it
  auto-runs, not when it finishes — a refresh mid-tour no longer makes
  it re-run on every dashboard load.

### Added

- First-visit dashboard onboarding tour (driver.js overlay + floating "?"
  replay button), ported from qkit/stockkit. Seen-state tracked in the new
  `vendor_prefs` table.
- Shared-session SSO across `*.merqo.io` kits: `NEXT_PUBLIC_AUTH_COOKIE_DOMAIN`
  scopes the Supabase auth cookie to `.merqo.io` in production, so signing
  in on one kit signs you in on the rest. A one-time cleanup in
  `src/lib/supabase/middleware.ts` clears each already-signed-in vendor's
  pre-existing host-only cookie (forcing a single re-login) without
  clobbering a same-request token refresh.

### Fixed

- Dashboard nav desktop links now render as the shared `Button asChild
variant="ghost" size="sm"` control instead of a hand-rolled `Link`,
  matching every other kit's dashboard nav.
- Login page brought to cross-kit parity: card container standardized to
  the shared `ElevatedCard`, Google icon extracted into `google-mark.tsx`,
  and wordmark/field/button sizing and copy aligned with the other kits'
  login pages.
- Browser-tab title now uses the cross-kit "Name | Tagline" Title Case
  format: "Paykit | Vendor Payments" (was "paykit: PayNow payments").
- paykit supports both `paynow` and `pointer` (BYO QR/link) payment
  configs, so "PayNow payments" / "shared PayNow payment engine" undersold
  it — reworded to "Vendor Payments" / "shared vendor payment engine"
  (title, description, footer, AGENTS.md).
- `.husky/lib/pre-commit.sh` used `xargs -d '\n'`, a GNU-only flag not
  supported by BSD xargs (macOS default) — broke every local commit
  touching a staged .ts/.tsx/.js/.mjs/.cjs file. Swapped for portable
  `tr '\n' '\0' | xargs -0`.
- Landing and footer "Log in" links renamed to "Sign in" for label parity
  across all Merqo Business kits.
- Dashboard and landing navbar height, padding, and logo size now match
  qkit's spec (`px-5 py-3.5`/`py-4`, `text-3xl` logo).

- Browser-tab title lowercased to match the kit naming convention (was
  "PayKit", PascalCase reserved for the logo mark only) and given a tagline:
  "paykit: PayNow payments".
- Google OAuth on `/login` now forces an English consent screen
  (`queryParams: { hl: "en" }`), matching merqo/qkit/loopkit.

### Added

- Real "Forgot password?" flow on `/login` (sign-in mode only): emails a
  Supabase reset link via `resetPasswordForEmail`, landing on
  `/auth/callback` → `/dashboard/profile`'s existing "Change password"
  field. Toasts an error when the email field is empty or the call fails.
- A real, clickable Pro-upgrade action on the dashboard Plan page
  (`UpgradeCta`) — files an in-product request via the new
  `requestProUpgradeAction` server action instead of just describing the
  upgrade in text; no payment provider involved, Pro is granted manually.
- `BackButton` (`@/components/back-button`), ported from qkit: a real
  hit-target "leave this page" button, replacing the plain underlined
  `<Link>` previously used on the dashboard Plan and Profile pages.
- FAQ link in the landing nav (`landing/nav.tsx`), jumping to the existing
  `faq.tsx` section.
- Login card now uses the shared `Wordmark` (was plain "paykit" text) and a
  real Google "G" mark next to "Continue with Google" (was a bare label,
  no brand glyph).

### Fixed

- `SupportForm`'s category `ToggleGroup` was missing `spacing={1.5}`,
  rendering the category buttons edge-to-edge instead of qkit's
  separated-pill layout.
- Dashboard nav's mobile burger button appeared at the wrong breakpoint
  relative to the inline links, and the account-menu `TierBadge` pill was
  misrendered; both fixed alongside a `Button` sizing fix.
- Sign-up on `/login` no longer silently redirects to `/dashboard` when
  Supabase returns no session (email confirmation on) — it now shows a
  "Check your email" state, with "Back to sign in" returning to the normal
  form.
- templateCentral 5.12 harness sync: `docs/constitution.md` references in
  `.claude/settings.json` and `AGENTS.md` corrected to the canonical
  uppercase `docs/CONSTITUTION.md` casing (already used by
  `protect-files.sh`) so the ask-gate would actually fire if that file is
  ever added; removed the unused, unwired `.claude/hooks/verify.sh`; bumped
  `pnpm/action-setup` in CI from v4.3.0 to v4.4.0.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- Migrated git hooks from lefthook to husky — lefthook's unsigned
  `lefthook.exe` is unconditionally blocked by Windows Smart App Control on
  this machine; husky has no native binary. Same checks, same rigor.
- `FeedbackForm`'s NPS score picker and comment field now use shadcn
  `ToggleGroup`/`Textarea` instead of hand-rolled radio buttons and a plain
  `<textarea>`, matching `SupportForm` and qkit's equivalent component. No
  behavior, copy, or schema change.

### Security

- Adopt the immutable audited shared UI commit for upload lifecycle, storage URL validation and safe money parsing fixes; constrain its build permission to the locked source URL.

- Bumped `next` 16.2.10 → 16.2.11, clearing 9 known advisories (4 high: App
  Router middleware/proxy bypass, Server Actions DoS, Server Actions SSRF
  on custom servers, rewrites SSRF via attacker-controlled hostname; 5
  moderate: response-body cache confusion x2, unbounded Server Action
  payload on Edge, Image Optimization SVG DoS, internal Server Function
  endpoint disclosure) — all fixed upstream, no app code changes needed.

### Added

- `GET /api/merqo/vendor-status` and `POST /api/merqo/vendor-provision` —
  merqo hub integration routes, bearer-secured via new `MERQO_METRICS_SECRET`/
  `MERQO_PROVISION_SECRET` env vars. Both routes are read-only: paykit has no
  safe default for `vendor_payment_config`'s `payee_name`/`uen`/`mobile`
  fields, so provisioning only reports whether a vendor has already
  configured payment collection (`needs_setup: true/false`), never creates a
  placeholder row.
- **Real "Get help" support form**, replacing the mailto-link interim
  pattern — files into the shared cross-kit `merqo.support_messages`
  inbox (Merqo team picks it up in `/admin`), same pattern qkit's own
  local support form uses, now shared infrastructure any kit can call.

### Fixed

- Dashboard account menu was missing the dropdown chevron qkit/loopkit both
  show, and the nav wordmark used the generic (still shadcn-default,
  near-black) `--primary` token instead of paykit's own mint brand color
  already used everywhere else (landing wordmark, hero, icons).

### Docs

- Added the `src/lib/`, `src/lib/payments/`, `src/lib/supabase/`,
  `src/components/`, `src/components/landing/`, and `src/components/ui/`
  `README.md` files — previously bypassed via the `skip-readme-check`
  label on prior PRs that touched those folders.

### Changed

- Search boxes on Bookings, Payments and the admin vendor list use the shared `SearchField`: a 44px touch height, a clear button and Escape to clear.
- Sign-in, sign-up and password-reset errors use the shared `authErrorMessage`; the local copy of the auth error and weak-password mapping is gone. The wrong-password line now reads "Email or password is wrong. Try again or reset your password.", and a network failure now shows "Check your connection and try again."
- The hosted payment page polls through the shared `usePolling`: it checks once on open, then every 5 seconds, and pauses while the tab is hidden.
- Singapore calendar days come from the shared `sgDayKey`; the local `sgtDate` is removed.
- `eslint.config.mjs` expanded from one hand-picked sonarjs rule to the
  plugin's full `sonarjs.configs.recommended` set (206 of 268 rules at
  `error`), with scoped overrides for generated shadcn primitives and
  test-fixture false positives. Fixed every real finding it surfaced: 4
  nested ternaries de-nested (display-string logic only, no behavior
  change) and 2 `concise-regex` simplifications.
- Code-debt sweep: `merqo-auth.ts`'s `bearerOk`/`provisionBearerOk` shared
  the same constant-time bearer-check logic twice; extracted into one
  `bearerMatches()` helper. The identical `formatCents()` currency
  formatter, previously copy-pasted in `admin/page.tsx`,
  `dashboard/stats/revenue-chart.tsx`, and
  `dashboard/transactions/transaction-table.tsx`, now lives once in
  `src/lib/utils.ts`. Removed `schemas.ts`'s `parseSocialLinks` — dead
  code with zero callers (the real `social_links` data flow reads
  straight from the merqo RPC response, never through this function).

### Security

- Adopt the immutable audited shared UI commit for upload lifecycle, storage URL validation and safe money parsing fixes; constrain its build permission to the locked source URL.

- `vendorPaymentConfigInputSchema`'s pointer `url`/`qr_image_url` and
  `socialLinksSchema`'s social link fields validated only with
  `z.string().url()`, which accepts any scheme — `javascript:`, `data:`,
  `file:`, etc. The pointer `url` is later rendered as a real link both in
  the vendor's own dashboard and, via `/api/v1/checkout`'s `"link"`
  response type, in front of an end customer on whichever kit's checkout
  UI renders it. Added an `isHttpUrl()` refinement restricting all of
  these fields to `http:`/`https:` at the schema layer.
