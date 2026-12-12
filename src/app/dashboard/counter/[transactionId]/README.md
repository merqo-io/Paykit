# [transactionId]

## Purpose

Counter view of one walk-up payment: the PayNow QR for the customer to scan. Free tier.

## Contents

- `page.tsx` - `CounterPage`: loads the vendor's own transaction (404 otherwise) and renders `CounterView` with a validated `return_to`, and `confirmHref`, the transaction's confirm page (keeping a valid `return_to`) that a claim links to as "Check screenshot".
- `page.dom.test.tsx` - jsdom tests for the pending, claimed and already-confirmed states.
