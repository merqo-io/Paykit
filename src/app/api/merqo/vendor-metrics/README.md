# merqo/vendor-metrics

## Purpose

`GET /api/merqo/vendor-metrics?email=` returns one vendor's own numbers for the
paykit tile and the overview page on merqo's vendor dashboard. Authorization is
`Bearer <MERQO_METRICS_SECRET>`.

## Contents

- `route.ts` — the handler. Response:
  `{ product: "paykit", generated_at, metrics: [{ key, label, value, hint? }], overview? }`.
- `route.test.ts` — contract, error statuses, tenant scoping, day boundaries,
  refunds, the plan limit and the overview.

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

## Overview

Money is integer cents and days are Singapore days.

```
overview: {
  sales: { today, yesterday, week },   // each { cents, count }; week is null unless the plan is "pro"
  refunds: { today, yesterday, week }, // each cents; week null in the same case
  has_sales: boolean,
  todo: {
    waiting: { count, cents },
    new_inquiries: { count, event_date },   // "YYYY-MM-DD" or null
    balances_due: { count, cents, next }    // next: { booking_id, due_date, event_date, cents } or null
  },
  coming_up: [{ booking_id, event_date, balance_cents }],  // at most 3
  setup: { payments_ready: boolean }
}
```

- `sales`: confirmed payments by the day they were made, gross of refunds,
  excluding `qkit` payments because QKit reports those itself. `week` is today
  and the 6 days before it.
- `refunds`: every refund on a confirmed payment, `qkit` ones included because
  QKit never sees them, in the period of the payment it belongs to.
- `has_sales`: any confirmed payment ever.
- `waiting`: every `claimed` payment.
- `new_inquiries`: status `new`. `event_date` is set only when there is exactly
  one (and may still be null).
- `balances_due`: `deposit_paid` bookings whose balance is overdue or due within
  7 days; `next` is the earliest due date, ties by id.
- `coming_up`: `deposit_paid` or `fully_paid` events from today, earliest first,
  ties by id. `balance_cents` is 0 when fully paid.
- `payments_ready`: a payment config is saved (PayNow, payment link or own QR),
  the same rule as checkout and onboarding.

If any overview read fails, it is logged and `overview` is left out; the
response is still `200` with `metrics`. A failed read is never shown as zero,
false or an empty list. The overview also has 1500 ms from the start of the
request (after auth); past that it is left out the same way, so it cannot push
the metrics past the hub's 2000 ms timeout.

## Errors

`401` bad or unset secret, `400` missing or invalid email, `404` unknown email,
`503` any failed metrics read, including plan or refunds, so gross is never
reported as net.

## Connectivity

Metric building lives in `@/lib/merqo-vendor-metrics` and the overview in
`@/lib/merqo-overview`, whose reads run alongside the metrics reads. Reads use the
service-role client and are scoped to the resolved vendor; refunds are scoped
through an inner join on their payment. The hub gives up after 2000 ms, so
payments and refunds are filtered to the window in the query and waiting
payments are counted without reading rows.
