# [transactionId]

## Purpose

One payment for the vendor to accept or decline. Free tier.

## Contents

- `page.tsx` - `ConfirmPage`: amount, order reference, status, the customer's screenshot, the amount-match hint (success tone when found, warning tone when not) and duplicate warning when the evidence has them; an unpaid payment of a cancelled booking is labelled "Booking cancelled"; a claim with no screenshot says so in the warning tone. Accept shows only for pending or claimed, Decline only for claimed; a confirmed payment shows the done state with a "Back" link to a valid `return_to`, otherwise to the booking (`order_ref` `booking:<uuid>:deposit|balance`) or the claimed payments, and any other status is read-only. Accepting asks once more when the payment is not claimed, has no screenshot, the screenshot could not be loaded, its amount does not match, it is a duplicate, or the duplicate check could not run (the rules and wording are `acceptWarning` in `lib/accept-warning.ts`, shared with the kit evidence API). Another vendor's id is a 404.
- `page.dom.test.tsx` - jsdom tests for the states above.

## Page width

The confirm-payment page sits in `PageContainer` from `@merqo/ui` at the `form` width, and carries no `max-w-*` class of its own. Its `loading.tsx` uses `FormLoading`, the same width.
