# landing

## Purpose

The marketing homepage (`src/app/page.tsx`), broken into one section per
file. No data fetching. Client state is limited to the interactive demos: the
hero's state switch, the story's stage and the sample
ledger search, plus the `authed` prop threaded down from the page for the nav
sign-in/dashboard link.

## Contents

- `account-nav.tsx` — Client Component that wires `@merqo/ui`'s `LandingAccountNav` (a Client Component so the server actions can be passed in; links come from the root `AppLinks` provider). `nav.tsx` renders it for signed-in users.
- `nav.tsx` — sticky top nav built on `@merqo/ui`'s `LandingNav` shell
  (v0.59.1). The `wordmark` slot holds the `Wordmark` link; About and FAQ
  (`/about`, `/faq`) are passed as plain-data `links`, which the shell shows
  inline from `sm` up and collapses into a burger menu below it, so the
  header stays one line on phones. The `end` slot holds only the account
  controls: `@merqo/ui`'s `LandingAccountNav` (Dashboard link plus account
  menu with Sign out, Get help, Feedback) when signed in, or Sign in and
  Join the waitlist when signed out. `Nav` takes a `user` (`NavUser | null`)
  built by `landingNavUser` in `@/lib/landing-nav-user`; the help and
  feedback server actions come from `@/app/actions/landing-account`.
  Errors use the shared sonner toast, and the root layout mounts the
  `Toaster`.
- `nav.dom.test.tsx` — asserts the About link, the Sign in/Join the
  waitlist/Dashboard state switch, and that the account menu opens by touch
  and offers Sign out, and that the wordmark link draws the 2px focus ring.
- `hero.tsx` - headline, lede, waitlist CTA, an "Early access" badge with a
  line that PayKit never holds your money (the only readiness statement on the
  page) and the payment object. No stat row.
- `waitlist.ts` - `WAITLIST_URL` (every signup CTA) and `PILOT_PRICING_LINE`
  (the only pricing statement on public pages).
- `checkout-card.tsx` - `CheckoutCard`, the hero's product object: a
  `PhoneFrame` holding the customer's pay page with a segmented control
  (Awaiting payment, Marked paid, Received, `aria-pressed` buttons, 44px targets), the vendor-side pill for that state and one
  polite live region. Client state only.
- `pay-screen.tsx` - the screens drawn inside phones: `PayScreen` (customer),
  `VendorScreen` (three Orders rows, the story order highlighted). The QR
  encodes `https://paykit.merqo.io/faq`, never a PayNow payload. Its box stays true white in dark mode so scanners keep the contrast.
- `payment-story.tsx` - `PaymentStory` (`#how`), one order told on two screens through `@merqo/ui`'s `DeviceStory`: the customer's iPhone (`PhoneFrame`, realistic, Safari bar) and the vendor's `TabletFrame`. One stage (0 to 2) drives both; scrolling a step, tapping a step and the two on-screen buttons all set it.
- `after-payment.tsx` - `AfterPayment` (`#after`), the part of PayKit that is
  not the QR: a searchable sample ledger (same columns and status labels as
  `dashboard/transactions`), a report block (Total revenue, Payments, Avg /
  day tiles and a bar chart by day, all derived from one set of sample days
  in plain HTML; Kit and Created columns hide on phones). Each block has its
  point beside it (ledger and refund tracking that only records; reports with
  CSV; Free's 30-day history, and search, full history, full reports, CSV and
  refunds marked as paid), with no numerals. Labelled as sample data; imports nothing from the
  dashboard.
- `status.tsx` - `STATUS` (labels and tones copied from the dashboard's
  `TransactionStatusBadge`) and `StatusPill`, so one colour means one state
  across the hero, story and ledger.
- `sections.tsx` - `LandingFaq` (three `FaqRows` picked by question from
  `FAQ_GROUPS`, plus a link to `/faq`) and `LandingClosing` (FAQ-column layout,
  with `PILOT_PRICING_LINE`, the waitlist CTA and the funds statement).
- `rhythm.ts` - `CONTAINER` and `SECTION_PAD_Y`, the one width and spacing
  scale for every block.
- `sections.dom.test.tsx` - three FAQ rows that open and the closing call.
- `checkout-card.dom.test.tsx` - hero state switching and the live region.
- `payment-story.dom.test.tsx` - three steps on two framed devices, the QR with no confirm button first, and the walk to Received and replay.
- `after-payment.dom.test.tsx` - sample labelling, ledger search, derived
  tiles, and status labels kept in step with the dashboard's badge.
- `BackToTop` — shared scroll-to-top control imported from `@merqo/ui`.
- `wordmark.dom.test.tsx` — text, mint accent and caller size override.
- `wordmark.tsx` — `Wordmark`: thin wrapper over the shared `Wordmark` shell
  from `@merqo/ui` (weight, tracking, size); supplies the "PayKit" letters, mint accent on "Pay"
  (distinct from QKit's ember / LoopKit's gold). Kit names are PascalCase in
  prose too, per the owner's 12-02 brand casing decision.

## Surfaces

The checkout card and FAQ rows use `rounded-lg`, the single small radius for
page surfaces; the phones keep their own device corners. The landing has no glow, shadow or section reveals, and the
body carries no background wash, per the shared public page rules. Mockup font sizes are rem so the text-size adjuster scales them.

## Connectivity

Assembled by `src/app/page.tsx` in the order listed above (nav → hero →
story → after payment → faq → closing call → footer → back-to-top). The
footer is `src/components/site-footer.tsx`, outside this folder, because the
dashboard and `/about` use it too. `wordmark.tsx` is also used by
`dashboard-nav.tsx`, `site-footer.tsx` and the not-found and error pages.

## Shared package note

`back-to-top.tsx` moved to `@merqo/ui` (v0.31.0) as `BackToTop` — it was byte-identical across four kits.

## Parent

[components](../README.md)

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

The nav's signed-out buttons rely on the shared `Button`'s `pointer-coarse:h-11` (no `sm:h-8` override), so they stay 44px on tablets. The `after-payment.tsx` ledger mock formats amounts with the shared `formatMoney`.
