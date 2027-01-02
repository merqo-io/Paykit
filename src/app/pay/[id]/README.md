# [id]

## Purpose

`/pay/{transaction_id}?k=<token>`: where a calling kit sends its customer to
pay. A kit gets the link from `POST /api/v1/checkout` (`return_url`, `title`,
answer `pay_url`). The page shows the amount, the kit's title and the
payment code, takes the payment screenshot and the "I've paid" claim, and
sends the customer back to the `return_url`.

A booking payment (`kit_slug` `paykit`, `order_ref`
`booking:<id>:deposit|balance`) is linked from the vendor's booking page and
has no `return_url` and no expiry. While it is `pending`, `@/lib/hosted-booking`
reads its booking: a cancelled one shows "This booking was cancelled" with no
code, the claim is refused and the open page's status poll switches to the same
notice. A booking that cannot be read shows the retry notice and takes no claim.
No other payment reads a booking. Its PayNow QR is shown with a current expiry
date (`@/lib/booking-qr`), because it is paid long after the checkout.

## Authorization

There is no sign-in. The `k` token is the whole authorization, and
`@/lib/hosted-pay`'s `loadHostedPayment` checks it on every read and action:
the stored sha256 is compared in constant time. A missing, malformed or wrong
token, an unknown id and a transaction with no pay page all answer the same 404. The browser is sent the amount, title, seller name, status, payment code and
return address and nothing else: no vendor id, order reference, kit name or
hash. The one time it is sent is `expires_at` (the kit's deadline for an unpaid order). The seller name is the vendor's PayNow payee name, else the business name
on their inquiry form, else none.

## Contents

- `page.tsx`: the server page. Answers 404 for a malformed id or token before any limiter or database call, rate limits the view by address and token ("Too many tries" only when actually limited; a limiter outage shows the same retry notice as a failed read), reads the payment, and shows the panel while it is `pending`. A `claimed` or `confirmed` payment goes straight to the return address; with none, `claimed` renders the panel in its checking state and `confirmed` the final notice. `noindex` and `no-referrer`.
- Expiry: a calling kit may send `expires_at` on `POST /api/v1/checkout`. A `pending` payment past it shows the "This order has expired" notice instead of the panel, and `claimHostedPayment` refuses it at action time (`expired: true`), so a page rendered before the deadline cannot claim after it. The open panel shows a live "Pay within mm:ss" countdown (client-only, so server and first client render match) and swaps to the notice when the time passes. `claimed` and `confirmed` payments ignore `expires_at` (the customer may already have paid; the vendor decides), and a null `expires_at` means no limit. This narrows migration 0023's note for the customer's hosted-page claim on unclaimed rows only; the v1 API claim, unclaim and confirm routes used by calling kits are unchanged.
- The QR sits on a fixed white box (`bg-white`) in both themes, because scanners need true white behind the code.
- `pay-panel.tsx`: the client panel, holding the state, polling and actions, laid out as one compact column (no numbered sections). Its pieces live in `pay-steps.tsx`: `PayCode` (a `Card` with the PayNow QR, "Save QR image" and a one-line on-this-phone tip; the vendor's own QR image in a `Card`; or a payment link button), `ProofSummary` (thumbnail, file name and a tick, a `role="status"` row so a screen reader hears the screenshot is attached) and `ProofUpload` (the picker, resized in the browser, then checked against the same type and size limits as the server), and `ClaimControls` ("I've paid"). The header leads with the seller title and the amount, with the payee and the countdown as small meta lines. Polls the status through the shared `usePolling` (on open, then every 5 seconds, paused while the tab is hidden), so a payment confirmed from elsewhere moves the customer on.
- After a claim (payments with no return address; with one the customer is sent back as before): the panel says the seller is checking and keeps polling, including after a reload (`page.tsx` passes `initialClaimed`). `confirmed` shows the final notice and stops polling. There is no declined status: a decline moves `claimed` back to `pending`, so a page that saw `claimed` and then reads `pending` announces it (`role="alert"`), clears the screenshot and offers the claim again. Past `expires_at` (or when a second claim is refused as expired) it shows the decline without the code or claim button. Polling is every 5 seconds for 2 minutes after the claim (or after load when already claimed), then every 20; after 5 failed reads in a row the checking notice suggests a refresh, and a failure is never read as a decline. A status answer requested before the page changed state is ignored, so a late `pending` is not read as a decline. The decline survives a reload: for a `pending` payment `page.tsx` asks `wasDeclinedByVendor` (the latest `payment_audit` claim, unclaim or confirm row is an `unclaimed` by the seller, from the dashboard or relayed by a kit) and passes `initialDeclined`, or shows the declined-and-expired notice instead of the expired one. If that read fails, an expired order gets the retry notice (never "do not pay") and an unexpired one renders as not declined. That includes payments with a return address whose customer comes back.
- `actions.ts`: `claimHostedPayment` and `getHostedPaymentStatus`, the page's whole write and read surface. Each checks its arguments (including the id and token shape, before the limiter), rate limits by address then token (a limiter outage is treated like a failed read), and reads the payment by token. The claim requires exactly one screenshot (`@/lib/proof-file`'s `readProofFile`) and runs `@/lib/claim`'s `claimTransaction`, so it stores the screenshot before the claim commits and a failure leaves the transaction pending. A committed claim revalidates the dashboard layout so the vendor's Payments badge recounts.
- Type scale: body text is `text-base` (16px) at 390px, with the amount at `text-4xl` and meta lines (countdown, payee, tip, file name) at `text-[13px]`, so the page needs no zoom on phones. Buttons are at least 44px tall.
- `notice.tsx`: the single `Notice` (heading plus one line) used by the page and the panel for claimed, confirmed, declined after expiry, expired, too many tries and could not load.
- `not-found.tsx`: the 404 body (the shared `NotFound`), "This payment link is not valid", with the buyer's next step (ask the stall to show a new QR). It names no stall because every bad-token case must look the same. `Notice` takes an optional `next` line so every notice says what to do.
- Inline errors render through `@merqo/ui`'s `FormError` (centred, `role="alert"`).: it would stream a 200 shell before `notFound()` runs, and a bad link must stay a real 404.
- Errors (claim, resize, save QR, upload) render inline with `role="alert"` next to the control that caused them. Toasts are for success only. Tapping "I've paid" with no screenshot also moves focus to the upload control, so a phone scrolls back to it. Its label shows a 2px offset ring while the hidden file input has keyboard focus.
- Busy states: "I've paid" reads "Sending…" and "Save QR image" reads "Saving…" while they run, each disabled with `aria-busy`.
- `leave.ts`: `leaveTo(url)`, the full-page navigation to the return address, in its own module so a test can replace it.
- `qr-image.ts`: `renderSvgToPngBlob`, for "Save QR image".
- `*.test.ts(x)`: actions, page and panel tests.

## Connectivity

`next.config.ts` allows a 2 MB server-action body here, sets
`Referrer-Policy: no-referrer` and `X-Robots-Tag` on `/pay/*`, and traces the
OCR files into this route, because a claim made here schedules the same
amount check as the claim endpoint.

## Tab title

`page.tsx` exports `metadata.title = "Pay"`, which the root layout's `%s | paykit` template turns into "Pay | PayKit". `src/app/page-titles.test.ts` checks it.

## Parent

[pay](../README.md)

`claimHostedPayment` and `getHostedPaymentStatus` parse the id and token with `hostedPayRefSchema` before any read.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

The pay panel uses `useAsyncAction` from `@merqo/ui` and `cn` from `@merqo/ui/primitives`; `callHandler` in `lib/utils.ts` adapts the server-action thunk.

The amount shown above the QR renders through `@merqo/ui` `Money` ("S$4.50").
