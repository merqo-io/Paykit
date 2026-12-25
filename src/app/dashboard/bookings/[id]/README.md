# booking detail

`page.tsx` reads the vendor-owned booking and its linked transactions, returns
404 for missing/inaccessible records, and renders payment and booking controls.
Next 16 route params are asynchronous.

When the booking was converted from an inquiry, the details list adds
"Booking terms" with the client's acknowledgment (`getInquiryForBooking`).

## Payment display

The page renders server-generated QR markup only for QR checkouts and passes
that string to the synchronous `transaction-status-card.tsx`. Persisted
`checkout_kind` and `checkout_label` preserve the original link/image identity;
links remain links and uploaded QR images remain images. Unknown older pointer
checkouts show an unavailable-instructions message instead of guessing their
original display type. A displayed instruction is not payment verification.

Each card shows a received payment's refunded amount (`RefundedNote`), including
on a cancelled booking; if refunds cannot be read the card shows no amount and
the page says so. An unpaid payment of a cancelled booking is badged "Booking
cancelled".

## Controls

- `recover-deposit-button.tsx` retries deposit setup for a saved booking whose
  initial checkout or guarded link failed; when payment details are missing its
  error toast links to `/dashboard/config`.
- `create-balance-checkout-button.tsx` requests the balance after deposit setup,
  while no balance is linked. When payment details are missing its error toast
  links to `/dashboard/config`.
- `cancel-booking-dialog.tsx` allows cancellation and optional refund bookkeeping.
  When refunds cannot be read the page says so and the dialog offers no amount.
  Its refund field appears when exactly one linked transaction is confirmed;
  otherwise refunds remain available from the transaction page.
- `reschedule-booking-dialog.tsx` edits event and balance-due dates.
- The booking ID row uses `booking-id-copy.tsx`, a client wrapper around `CopyButton` from `@merqo/ui` that toasts on clipboard failure, so vendors can copy the identifier for QKit booth linking.
- `payment-link.tsx` shows on a deposit or balance that is `pending` on a live
  booking: "Copy payment link" for its hosted `/pay` page, or "Create payment
  link" for one without (`pay-link-actions.ts`, which writes only the pay page
  columns, so the QR and amount stay). The server rebuilds the link
  (`@/lib/booking-pay-link`); the browser adds this site's origin.
- The QR on an unpaid payment is drawn with a current expiry date
  (`@/lib/booking-qr`).
- `print-booking-button.tsx` prints the summary; action controls are print-hidden.

Cancelled bookings hide mutation controls. Every action revalidates its inputs
and ownership; visibility is not authorization. Dialog tests cover successful
close/reset and failed-submit retention. Page/display tests cover missing rows,
control eligibility, checkout kinds and legacy fallback.

The page header keeps its default bottom margin: this page spaces its sections with `space-y-*`, which a `mb-0` on the header would cancel.

## Tab title

`page.tsx` exports `metadata.title = "Booking"`, which the root layout's `%s | paykit` template turns into "Booking | PayKit". `src/app/page-titles.test.ts` checks it.

## Parent

[bookings](../README.md)

The QR card's `dangerouslySetInnerHTML` is `qrSvg()` output over a server-built payload.

The page header uses `PageHeader` (status, balance-due and print sit in its
actions and wrap on narrow screens). Missing values read "Not set".
`cancel-booking-dialog.tsx` takes `isPro`: Pro vendors get an S$ refund field
validated inline; free vendors see a short hint that refund tracking is on the
Pro plan. The gating itself (RLS and server action checks) is unchanged. The
page reads the plan with `readVendorPlan`.

Page chrome here (PageHeader) comes from `@merqo/ui`; PayKit keeps no local copy.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

Class composition (`cn`) comes from `@merqo/ui/primitives`.

## Layout

`page.tsx` has no eyebrow. It groups the booking into Customer (phone with call and WhatsApp links via `../customer-phone.tsx`, terms), Amounts and Booking ID sections, then the payment cards and actions. The Free-plan refund hint in `cancel-booking-dialog.tsx` links to `/dashboard/plan`; the refund gate itself is unchanged.

Money and times here come from `@merqo/ui` (`Money`, `formatMoney`, `Timestamp`, `formatDate`, `formatDateTime`): "S$4.50", "7 Nov 2026", Singapore time.

Signed-out and stale-terms vendors come back here after sign-in or terms acceptance: the page passes its own path and query to `getVendorSession` as `returnTo`.

The cancel and reschedule dialogs show their inline error through the shared `FormError`.

The Customer, Amounts and Booking ID blocks are `@merqo/ui` `ElevatedCard`s with a `Section` each, and `transaction-status-card.tsx` is an `ElevatedCard` too.

## Page width

The booking detail page sits in `PageContainer` from `@merqo/ui` at the `form` width, and carries no `max-w-*` class of its own. Its `loading.tsx` uses `FormLoading`, the same width.

## Payments on the booking

Each payment card shows the shared `TransactionStatusBadge`. An active booking's pending payment has "Mark as paid" and a claimed one "Review payment", both opening `/dashboard/confirm/[id]` and hidden in print. The QR, image or link shows only while the payment is `pending` on a booking that is not cancelled (`isStillToBePaid`, which the page also uses to decide which QR to render): a `claimed` customer has already paid and a `confirmed` payment is received. A cancelled booking keeps only "Review payment" for a claimed payment (the money may have arrived) and says to check for it.

The cancel dialog hints the largest refund (amount less earlier refunds) and rejects a bigger one inline.

## Removing customer details

A cancelled or fully paid booking with no claimed payment offers "Remove
customer details" (`customer-details-removal.tsx`,
`remove-customer-details-dialog.tsx`). `removal-check.ts` asks the database
whether a received payment is still unrefunded (also warned when unreadable)
or a refund reason was typed. Once removed, the page shows the date instead.
