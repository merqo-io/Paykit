# counter

## Purpose

Counter view for a walk-up order: the vendor shows the customer a PayNow QR and marks it paid. Free tier.

## Contents

- `[transactionId]/page.tsx` — loads the vendor's own transaction (404 otherwise) and renders `CounterView`, with `confirmHref` pointing at the transaction's confirm page (keeping a valid `return_to`).
- `counter-view.tsx` — full-width QR, amount, status polled through the shared `usePolling` (on open, then every 3 seconds, paused while the tab is hidden, and stopping on a failed poll, a lost row or any non-open status), and "Mark paid" (reuses `ResolveButtons`). While waiting it says to mark paid only once the money shows in the bank. A customer claim shows in the warning tone with a "Check screenshot" link to the confirm page. When polling stops on a failed poll or a lost row, an "Updates stopped" alert offers Refresh, so the screen never looks live when it is not. A confirmed payment shows the done state with a "Back" link when `return_to` is valid. It passes no `acceptWarning`, so "Mark paid" stays one tap.
- `actions.ts` — `counterStatusAction`: current status of the vendor's own transaction.
