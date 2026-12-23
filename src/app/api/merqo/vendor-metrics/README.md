# merqo/vendor-metrics

## Purpose

`GET /api/merqo/vendor-metrics?email=` returns one vendor's own numbers for the
paykit tile on merqo's vendor dashboard. Authorization is
`Bearer <MERQO_METRICS_SECRET>`.

## Contents

- `route.ts` — the handler. Response:
  `{ product: "paykit", generated_at, metrics: [{ key, label, value, hint? }] }`.
- `route.test.ts` — contract, error statuses, tenant scoping, day boundaries,
  refunds and the plan limit.

## Metrics

| Pro                                    | Free                          |
| -------------------------------------- | ----------------------------- |
| Collected, last 7 days (headline)      | Collected today (headline)    |
| Confirmed payments made in last 7 days | Confirmed payments made today |
| Waiting for you to confirm (`claimed`) | Waiting for you to confirm    |

Days are Singapore days and a payment belongs to the day it was made, as in
Reports. Money is net of refunds: a refund reduces the period of the payment it
belongs to, and the payment stays counted. Free gets today because Reports
shows that plan no longer total. The payload carries no PayNow ID, payer detail
or reference.

## Errors

`401` bad or unset secret, `400` missing or invalid email, `404` unknown email,
`503` any failed read, including plan or refunds, so gross is never reported as
net.

## Connectivity

Metric building lives in `@/lib/merqo-vendor-metrics`. Reads use the
service-role client and are scoped to the resolved vendor; refunds are scoped
through an inner join on their payment. The hub gives up after 2000 ms, so
payments and refunds are filtered to the window in the query and waiting
payments are counted without reading rows.
