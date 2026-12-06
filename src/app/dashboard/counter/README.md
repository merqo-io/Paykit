# counter

## Purpose

Counter view for a walk-up order: the vendor shows the customer a PayNow QR and marks it paid. Free tier.

## Contents

- `[transactionId]/page.tsx` — loads the vendor's own transaction (404 otherwise) and renders `CounterView`.
- `counter-view.tsx` — full-width QR, amount, status polled every 3 seconds while the tab is visible (polling stops on a failed poll, a lost row or any non-open status), and "Mark paid" (reuses `ResolveButtons`). A confirmed payment shows the done state with a "Back" link when `return_to` is valid.
- `actions.ts` — `counterStatusAction`: current status of the vendor's own transaction.
