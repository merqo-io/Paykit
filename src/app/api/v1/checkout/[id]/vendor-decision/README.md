# `POST /api/v1/checkout/{id}/vendor-decision`

A calling kit relays its signed-in vendor's Accept or Decline, so the vendor
can decide without opening PayKit.

```
body { vendor_id: uuid, decision: "confirm" | "decline" }

200 TransactionStatusResponse   (the same shape as ../confirm)
409 { error }
```

- `confirm` moves `pending` or `claimed` to `confirmed`. `decline` moves
  `claimed` back to `pending`.
- 200 when the payment is now, or already was, at the target (`confirmed` for
  `confirm`, `pending` for `decline`). A repeat writes nothing.
- 409 when the status cannot move there, such as declining a confirmed
  payment. Unlike `../confirm` and `../unclaim`, it is never a 200 no-op, so
  the vendor is not told a decision took effect when it did not.
- 404 when the transaction is not this kit's or its vendor is not `vendor_id`.
- 400 for a bad id or body, 401, 429 (`vendor-decision:{kit_slug}:{ip}`,
  60/60s), and 503 when the read or the update fails.

A change writes an audit row with `{ by: "vendor_kit" }`, schedules the payment
status callback and revalidates the dashboard. A decline made here counts as
the seller's on the customer's pay page; a `../unclaim` (the customer's own
Undo) does not.

The pipeline is `@/lib/payment-transition`'s `runTransition`; the rules are
`@/lib/vendor-transition`'s `decideTransaction`, shared with the dashboard.

## Parent

[checkout](../../README.md)
