# confirm

## Purpose

Where a vendor accepts or declines a customer's payment on a phone. Free tier. Other kits link here instead of rendering their own payment buttons.

## Contents

- `page.tsx` — `ConfirmLookupPage`: `?kit=<slug>&order_ref=<ref>` looks up the signed-in vendor's own transaction and redirects to `[transactionId]`, keeping a valid `return_to`. No match shows an error; no query shows the form.
- `[transactionId]/page.tsx` — amount, order reference, status, the customer's screenshot (`loadVendorProof`), the amount-match hint when present, and the buttons. Another vendor's id is a 404.
- `done-notice.tsx` — `DoneNotice`: the terminal message ("Payment accepted.", in the success tone with a tick; a decline passes `tone="neutral"`) with a "Back" link when `return_to` is valid; the confirm page otherwise links to the booking or to the claimed payments. Shown on load for an already confirmed payment and after an action; it never redirects by itself.
- `resolve-buttons.tsx` — big "Accept payment" and "Decline" (decline only while claimed); shows a done state. The optional `acceptWarning` makes accepting take a second tap; only the confirm page passes it, so the counter stays one tap.
- `actions.ts` — `resolvePaymentAction(transactionId, "confirm" | "decline", returnTo?)` runs `applyVendorDecision` and redirects to `returnTo` only when `familyReturnUrl` accepts it.

## Page width

The find-a-payment search page sits in `PageContainer` from `@merqo/ui` at the `form` width, and carries no `max-w-*` class of its own. Its `loading.tsx` uses `FormLoading`, the same width.
