# bookings

Vendor-owned event bookings link a deposit checkout and a later balance checkout.
The database's `sync_booking_status` trigger derives payment progress from
confirmed transactions. Cancellation preserves linked transaction state; it does
not reverse a payment. Due reminders are dashboard badges, not scheduled sends.

## Actions and recovery

`actions.ts` validates amounts/dates and creates the booking through the vendor
session. Deposit creation uses the stable `booking:<id>:deposit` reference.
The deposit and balance checkouts in `actions.ts` ask for a hosted pay page with
no return address, and so does the retried deposit in `deposit-actions.ts`.
A checkout or link failure preserves the saved booking and asks the vendor to
retry from its detail page; no compensating booking deletion occurs.
When checkout answers 422 (payment details missing or incomplete) the action
sets `needsSetup`, and the toast says to set them up first and links to
`/dashboard/config` (`payment-setup-link.tsx`), for the deposit, its retry and
the balance.
`deposit-actions.ts` and `[id]/recover-deposit-button.tsx` provide that retry.
Service-role link RPCs receive the verified vendor, booking and transaction IDs.
Balance creation follows the analogous guarded `link_booking_balance` path.
When a customer reports the deposit or balance as paid, the vendor gets a
Telegram alert (`src/lib/booking-claim-alert.ts`).

Cancellation and rescheduling first read the booking under vendor RLS. Cancel
may also request refund bookkeeping, allowed only while the vendor is entitled to
Pro (`vendor_is_entitled()`, the merqo entitlement cache); a failed refund does not undo the
cancellation and is reported separately. Rescheduling updates dates without
inventing a new payment state. Audit helpers live in `lib/admin-audit.ts`.
Peer-kit checkout transitions use the separate `payment_audit` trail.

## Inquiries

Clients reach a vendor through the public form at `/inquire/{public_id}`
(`src/app/inquire/`). `inquiry-form-settings.tsx` creates or edits the
vendor's `inquiry_forms` row (business name, optional terms link and
version, on or off) and copies the public link. `inquiry-actions.ts` holds
`saveInquiryFormAction` (update first, insert when there is no row: an
upsert would write `vendor_id`, which has no update grant),
`setInquiryStatusAction` (contacted or declined, never a converted row) and
`deleteInquiryAction`, all under the vendor session. `inquiry-table.tsx`
lists inquiries not yet converted (declined ones stay listed but are not
counted in the heading; a failed read shows "Couldn’t load inquiries") with `inquiry-badges.tsx`'s status badge ("Inquiry"
for a new one); `TermsSnapshot` shows what the client accepted. `page.tsx`
states under the list that an inquiry with no booking is deleted 12 months
after it was sent (`purge_unbooked_inquiries`, migration `0038`).

Converting: the inquiry page opens `NewBookingDialog` prefilled and with a
hidden `inquiry_id`. `createBookingAction` saves the booking as usual, then
calls `linkInquiryToBooking` (`src/lib/inquiry-link.ts`, service role,
vendor-matched on both rows). A failed link never loses the booking. The
booking detail page shows the terms acknowledgment of the inquiry it came
from.

## Views

`page.tsx` renders the Inquiries section (settings, inquiry table) above
the bookings section, each heading with a count. The bookings list is driven
by URL params parsed in `list-params.ts` (`q`, `status`, `page`; invalid values
fall back to defaults; the search box is a shared `SearchField`) and queried through `searchBookings` in
`src/lib/bookings.ts` (RLS unchanged; search text is sanitized before it enters
the `or()` filter). `booking-filters.tsx` is a plain GET form (labels use `FORM_LABEL_CLASS`; the status select uses the shared `FILTER_SELECT_CLASS`); paging is the shared `UrlPager`. A failed query renders the shared `ListError` ("Couldn't load bookings") with a Try again link;
`customer-phone.tsx` renders the call and WhatsApp links used by both detail
pages. `booking-table.tsx` shows "No bookings match" with a Clear filters action (EmptyState `actions`) when
filters find nothing, and `new-booking-dialog.tsx`, which also takes an
optional `prefill` and `triggerLabel` for converting an inquiry.
The table is a client adapter for shared `DataTable` callbacks. The creation
form derives balance until the vendor edits it; the server always validates
that deposit plus balance equals total. `booking-badges.tsx` shares status and
due indicators with the detail view; its status chip is the same `StatusBadge`
as the payment status, with sentence-case labels. An empty list renders the
shared dashed `EmptyState`. Below 640px the booking and inquiry tables are
replaced (CSS only) by `PhoneList` rows: name + status, date + total, tap to expand
the balance indicator and a View link; the tables show from `sm` up.

`[id]/` displays payment instructions, deposit recovery, balance creation,
cancel/reschedule, copy-ID and print controls. The booking ID is the value a
vendor can paste into QKit's booth settings.

## Verification

Tests cover scoped reads, validation, retained-booking recovery, guarded links,
returned/rejected failures, cancellation/refund outcomes and dialog behavior.
Mocked action tests do not establish database RLS, locking or trigger behavior.
`new-booking-dialog.dom.test.tsx` covers the dialog; the form action runs in a React transition, so assertions on the amount errors it sets use `waitFor`.

## Tab title

`page.tsx` exports `metadata.title = "Bookings"`, which the root layout's `%s | paykit` template turns into "Bookings | PayKit". `src/app/page-titles.test.ts` checks it.

## Parent

[dashboard](../README.md)

Booking amount conversion uses `dollarsToCents` from `@/lib/money`; the action keeps its schema validation; the shared parser rounds on the decimal digits and also accepts `S$` and thousands separators.

Booking and transaction reads list their columns (`@/lib/columns`).

`actions.ts` keeps each action short with helpers: `linkDepositCheckout` (deposit checkout plus link), `linkSourceInquiry` and `recordCancellationRefund`.

`privacy-actions.ts` removes a customer's details from a finished booking
through `remove_booking_customer_details`, which does the ownership and state
checks in the database. A vendor session can only cancel a booking and move its
dates.

## Forms and dialogs

`field.tsx` holds `Field` (visible label, hint and inline error wired with
`aria-describedby` and `aria-invalid`, `h-11` input, no shadow) and
`MoneyField`, an S$-prefixed decimal text input. `@merqo/ui` `MoneyInput` is
not used: it is a controlled input that commits integer cents, while these
forms submit the typed text through `FormData` for the server to parse. New booking, inquiry form settings,
and the cancel and reschedule dialogs share it. Dialogs use one title,
description and `DialogFooter` with a single filled primary; destructive
actions use the destructive variant. Errors read "Could not ... Try again."
and toasts have no trailing period.

Page chrome here (EmptyState) comes from `@merqo/ui`; PayKit keeps no local copy.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

Internal-only helpers in `field.tsx` (`FIELD_INPUT_CLASS`) are not exported; knip flags unused exports.

Money and times here come from `@merqo/ui` (`Money`, `formatMoney`, `Timestamp`, `formatDate`, `formatDateTime`): "S$4.50", "7 Nov 2026", Singapore time.

Signed-out and stale-terms vendors come back here after sign-in or terms acceptance: the page passes its own path and query to `getVendorSession` as `returnTo`.

The new-inquiry and balance-due-soon badges use the `warning` tone instead of palette amber.

The list sections ("Inquiries" and "Your bookings") are `@merqo/ui` `Section`s, and the empty inquiry list uses its `EmptyState`. The phone-only card list and the GET filter form stay local: there is no shared equivalent.

## Cancel with a refund

Cancelling cannot be undone, so `cancelBookingAction` checks a requested refund before it writes (`refundBlocker`): the payment is this booking's deposit or balance, it is received, the plan allows refunds and the amount fits what is left after earlier refunds. A failed check or read leaves the booking as it was. The status update skips an already cancelled row, so of two concurrent cancels only one records a refund. A refund insert that still fails leaves the booking cancelled and tells the vendor to record it from Payments.

## Typed values survive errors

The New booking and Inquiry form dialogs submit through `submitKeepingValues` (`@/components/submit-keeping-values`), so React 19 does not reset their fields when the client check or the server returns an error.
