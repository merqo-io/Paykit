# paykit: connected gateways (checkout, auto-confirm, API refunds)

Status: DRAFT design, 2026-12-11. Not committed anywhere. Intended home:
`paykit/docs/superpowers/specs/2026-12-11-connected-gateway-design.md`.
Owner decisions needed before any build: see section 10.

Source facts read from paykit `origin/main` (cc956a2) and qkit `origin/staging`
(ac72f8da). Local paykit `main` is 74 commits behind; nothing was fetched or
checked out.

## 0. Relationship to the bank auto-detect spec (P6, 2026-10-13)

This spec is a **delta on P6**, not a replacement. P6 already designs:

- `getProvider(vendorId)` with `PAYKIT_PROVIDER=direct` as a global kill switch;
  `createCheckout` returning `{view, providerRef}`; `getStatus` for gateways;
  no SDKs (fetch + Zod); replay read of `(kit_slug, order_ref)` before calling a
  gateway; 5s gateway timeout falling back to a direct QR (`provider='direct'`).
- `vendor_gateway_connections` (service-role only, no RLS policies; credential
  encrypted with an owner-set env key; hashed endpoint id; webhook secret;
  `mode` observe|confirm; status; last event time; written only after the
  credential is proven).
- `POST /api/webhooks/{source}/{endpoint_id}` (raw-body signature check, 64KB
  cap, Zod, read-back from the gateway, rate limits, `auth_failures`, 200 on any
  authenticated event, outside `/api/v1` and `src/proxy.ts`).
- `detected_payments` ledger and `apply_detected_payment()` (SECURITY DEFINER,
  `search_path=''`, replay guard, `FOR UPDATE`, status-guarded confirm with
  `confirmed_via='auto'`, `payment_evidence` kind `gateway_payment`,
  `payment_audit` `auto_confirmed`, then `schedulePaymentStatusCallback`).
- `transactions.provider`, `provider_ref` (unique with provider),
  `confirmed_via`, `expires_at` (only `expires_at`, migration 0023, has shipped).

P6 decisions taken: 1A (vendor's own gateway, HitPay first), 2A (vendor's own
account, no platform account, no commission), 3A (observe mode, then confirm),
5A. Still open: decision 4 (is auto-detect Pro?), the AGENTS.md amendment, and
the regulatory confirmation. P6.3+ has not started; a grep of paykit
`origin/main` finds no `vendor_gateway_connections`, `detected_payments` or
`confirmed_via`.

P6 explicitly says **"paykit never calls a refund, payout or transfer
endpoint"**. This spec reopens exactly that one line, and adds a Stripe
Connect Standard path beside HitPay. Everything else is inherited.

What this spec adds:

1. Stripe Connect Standard (OAuth) as a second connection source.
2. A refund executor: paykit calls the gateway's refund API on the vendor's own
   account, tracks the refund to a terminal state, and mirrors it.
3. A kit API `POST /api/v1/refunds` (+ read) so qkit can request a refund.
4. qkit: a paid order becomes cancellable when, and only when, its payment was
   confirmed through a connected gateway; the cancel requests a paykit refund.

## 1. Goals and non-goals

Goals

- (a) Per-order checkout created through the vendor's gateway API (inherited
  from P6, extended to Stripe).
- (b) Payment confirmed automatically by signed webhook (inherited from P6).
- (c) Refunds issued through the gateway API, full or partial, started from the
  paykit dashboard or by qkit when a vendor cancels a paid order.

Non-goals

- No platform account, destination charges, application fees, payouts or
  transfers. The vendor stays merchant of record; money moves only inside the
  vendor's own gateway account, from the vendor's balance back to the payer.
- No refunds for `direct` (PayNow QR / pointer) payments. Those stay
  bookkeeping-only, exactly as today.
- No un-confirming a transaction. A refund is a separate record; it never
  changes `transactions.status` (current invariant kept).
- No payment-provider SDK. fetch + Zod, as P6.

## 2. How a vendor connects; where secrets live

### 2.1 HitPay (first, per decision 1A)

API key + webhook salt, as P6. Vendor pastes the API key in paykit settings;
paykit proves it with a read call, registers a webhook to
`/api/webhooks/hitpay/{endpoint_id}`, stores the salt. HitPay's "Connect
Merchant Accounts" OAuth exists but its scopes are unverified (P6 note); keep
the API key path until a sandbox test proves OAuth can create payment requests
and refunds without platform-account terms.

Refund capability: HitPay refunds via `POST /v1/refund` (payment id + amount).
**Verify in sandbox** that (i) a key without extra scope can refund, (ii)
PayNow-paid requests are refundable through the API (some PayNow rails refund
manually or not at all), (iii) partial refunds are allowed, and (iv) whether a
refund webhook exists or only the synchronous response. If (ii) fails, HitPay
PayNow payments are not API-refundable and section 6 marks them "refund in
HitPay dashboard" instead.

### 2.2 Stripe (Connect Standard OAuth)

Two options for the vendor's own account:

- **S1 (recommended): Connect Standard OAuth.** paykit registers one Stripe
  platform (no charges on it). Vendor clicks "Connect Stripe", authorises,
  paykit stores `stripe_user_id` (`acct_...`). All calls use the platform
  secret key from env plus `Stripe-Account: acct_...`, so the charge, its fees
  and its refunds are on the vendor's account (direct charges, no
  `application_fee_amount`). Vendor can revoke from their Stripe dashboard;
  paykit handles `account.application.deauthorized`. Webhooks arrive at one
  Connect endpoint (`/api/webhooks/stripe/connect`), signed with one platform
  secret, routed by `event.account`.
- **S2: restricted API key pasted by the vendor** (scopes: PaymentIntents
  write, Refunds write, read charges, webhook endpoints write). Same shape as
  HitPay; no platform at all. Weaker UX, vendors mishandle keys, but zero
  platform relationship.

Trade-off: S1 makes paykit a Stripe Connect platform. Stripe's platform terms
put some responsibility on the platform for its connected accounts even with
Standard accounts and direct charges; that strengthens the "inside the payment
flow" argument (section 9) and the PSA question. S2 keeps the P6 posture
exactly. Decision D3.

### 2.3 Storage

Reuse `vendor_gateway_connections` (P6) with:

- `source`: `hitpay` | `stripe`.
- `credential_ciphertext` (HitPay key, or Stripe restricted key under S2;
  NULL under S1), encrypted with `PAYKIT_GATEWAY_KEY` (owner-set env,
  AES-256-GCM, key id stored for rotation).
- `external_account_id` (new, nullable): `acct_...` under S1. Not a secret.
- `webhook_secret_ciphertext`: HitPay salt / Stripe S2 endpoint secret. Under
  S1 the Connect webhook secret is a single env var.
- `capabilities` jsonb (new): `{checkout, auto_confirm, refund}` booleans set
  by the connect-time probe; refund UI and the kit API read it.
- `mode`: observe | confirm (P6). Refunds require `confirm` (an observe-mode
  connection never moved the transaction, so there is nothing paykit can
  claim it confirmed and refund).

Service-role only; no RLS policies; never returned to the browser; decrypted
only inside route handlers / server actions. Disconnect wipes ciphertext and
sets status `revoked`, keeps the row for audit.

## 3. Per-order gateway refs (data model)

From P6: `transactions.provider` (`direct`|`hitpay`|`stripe`) and
`provider_ref` (HitPay payment request id; Stripe PaymentIntent id), immutable
via `protect_checkout_snapshot()`.

Add:

- `transactions.provider_charge_ref text null`: the object a refund targets.
  HitPay `payment_id` (from `payment_request.completed`); Stripe `latest_charge`
  (`ch_...`; Stripe refunds can also take the PaymentIntent, but storing the
  charge makes reconciliation explicit). Set once by `apply_detected_payment()`
  in the same statement as the confirm; immutable after.
- `transactions.gateway_connection_id uuid null` FK: which connection took the
  money. Needed because a vendor can disconnect and reconnect a different
  account; a refund must go to the account that was charged, or be refused.

`detected_payments` (P6) stays the inbound event ledger; refund webhooks also
land there with `outcome` `refund_event`.

## 4. Webhook route and mirror to qkit

Inherited from P6 unchanged for payments. Deltas:

- Stripe source: `payment_intent.succeeded` → read back the PaymentIntent with
  `Stripe-Account` → `apply_detected_payment()`. Under S1 one route
  `/api/webhooks/stripe/connect`; under S2 per-vendor
  `/api/webhooks/stripe/{endpoint_id}`.
- New refund events: Stripe `refund.updated` / `charge.refund.updated`
  (and `charge.refunded` as a fallback); HitPay refund status if a webhook
  exists, else polling via reconcile-on-read (P6 pattern: status reads older
  than 20s, at most once per 15s). Each calls `apply_gateway_refund_event()`
  (section 5.3).
- `charge.dispute.created` / reversals: recorded in `detected_payments.detail`
  only (P6 rule), surfaced as a dashboard flag. No automatic state change.

Mirror to qkit: unchanged seam. paykit fires `schedulePaymentStatusCallback`
→ qkit `POST /api/paykit/payment-status` (bearer `PAYKIT_CALLBACK_SECRET`),
which reads only `order_ref`, then pulls the truth with
`getCheckoutByOrderRef` and applies it. Section 7 adds refund fields to that
read so the same callback carries refund state.

## 5. Refund API and status flow

### 5.1 Table: extend `refunds`, don't fork it

Keep one `refunds` table so the existing total-≤-amount guard (migration 0020,
pgTAP `refund-integrity.test.sql`, `refund-concurrency.spec`) and the
"Refunded / Partly refunded" labels (`refundedCentsByTransaction`) keep
working. Add columns:

| column                            | type                                | note                                                                                 |
| --------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------ |
| `executor`                        | text not null default `'manual'`    | `manual` (bookkeeping, today) or `gateway`                                           |
| `status`                          | text not null default `'succeeded'` | `requested` → `pending` → `succeeded` \| `failed` (manual rows are born `succeeded`) |
| `idempotency_key`                 | text unique not null                | client-supplied for kit API calls; generated for dashboard calls                     |
| `provider_refund_ref`             | text null unique                    | `re_...` / HitPay refund id                                                          |
| `failure_code`, `failure_message` | text null                           | gateway's reason, sanitised                                                          |
| `requested_by`                    | text                                | `vendor:{uuid}` or `kit:{slug}`                                                      |
| `source_order_ref`                | text null                           | qkit order id when started by a cancel                                               |
| `updated_at`                      | timestamptz                         |                                                                                      |

Guard change: the ≤-amount sum counts rows with status in
(`requested`,`pending`,`succeeded`), so an in-flight refund reserves its
amount; a `failed` row releases it. Same `FOR UPDATE` on the transaction.

### 5.2 Flow

1. **Request** (`request_gateway_refund(tx_id, amount_cents, idempotency_key,
requested_by, source_order_ref)`, SECURITY DEFINER, `search_path=''`):
   lock tx; require `status='confirmed'`, `provider<>'direct'`,
   `confirmed_via='auto'`, `provider_charge_ref` not null, connection active
   with `capabilities.refund`; enforce plan gate (section 8); enforce
   sum ≤ amount; insert row `requested`. Same idempotency key → return the
   existing row (no second insert, no second gateway call).
2. **Execute** (route handler, after commit): call the gateway refund endpoint
   with the gateway's own idempotency header (`Idempotency-Key: refund:{row id}`
   for Stripe; HitPay equivalent if supported, else rely on the stored row and
   a read-before-retry). 10s timeout.
   - 2xx with terminal success → `succeeded`.
   - 2xx with pending (Stripe `pending`, bank-rail delays) → `pending`.
   - 4xx (insufficient balance, charge too old, already refunded, not
     refundable) → `failed` with code.
   - timeout / 5xx → stays `requested`; reconcile retries by reading the
     gateway for a refund with our idempotency key / metadata before ever
     re-posting. Never post twice without a read.
3. **Settle** via webhook or reconcile: `apply_gateway_refund_event()` moves
   `requested|pending` → `succeeded|failed` (status-guarded, never backwards),
   writes `payment_audit` (`refund_succeeded` / `refund_failed`) and
   `admin_audit`, then `schedulePaymentStatusCallback(tx)`.

Partial refunds: allowed; multiple rows; each its own gateway refund; label
logic unchanged. Gateway minimums (e.g. HitPay min amounts) validated in Zod
with the gateway's real limit once verified.

Failure surfacing: a `failed` row shows on the paykit transaction ("Refund
failed: insufficient balance in your Stripe account. Refund in Stripe, then
record it here.") with a "record manual refund" shortcut, so the vendor is
never stuck. A `requested` row older than 15 min is flagged "stuck, check your
gateway".

### 5.3 Kit API

- `POST /api/v1/refunds` (`verifyKitAuth`): body
  `{order_ref, amount_cents?, idempotency_key, reason?}`. Resolves the
  transaction by `(kit_slug, order_ref)`; omitted amount = remaining
  refundable. Returns `{refund_id, status, amount_cents}` or a typed error:
  `not_refundable_direct`, `not_gateway_confirmed`, `plan_required`,
  `connection_revoked`, `over_refund`, `gateway_unavailable`.
- `GET /api/v1/checkout?order_ref=` (existing): add
  `refunds: [{id, status, amount_cents, failure_code}]` and
  `refundable: {allowed: boolean, reason?, remaining_cents}` so qkit can
  decide whether to show "Cancel and refund" without a second call.

Zod on every body; rate limit as other `/api/v1` routes.

## 6. Which payments are refundable

Refund through the API only when all hold: provider is a gateway, confirmed
via that gateway (`confirmed_via='auto'`), `provider_charge_ref` present,
connection that charged is still active and has refund capability, plan gate
passes, remaining refundable > 0. A gateway transaction a vendor confirmed by
hand (gateway down, fell back to direct QR) is **not** API-refundable: paykit
cannot prove which charge it was.

## 7. qkit side

Today `cancelOrder` (`src/app/dashboard/order-cancel-actions.ts:59-64`)
returns "Paid orders can't be cancelled. Refund the customer directly." for any
`payment_status='confirmed'`, and `markOrderNoShow` refuses paid orders for the
same reason. Change, in `cancelOrder` only (no-show keeps refusing: a no-show
customer who paid is a refund decision, not a cancel side effect; revisit
later):

1. If `payment_status <> 'confirmed'`: unchanged path.
2. If confirmed: call paykit `GET /api/v1/checkout?order_ref=` (existing
   `getCheckoutByOrderRef` in `src/lib/paykit/client.ts`), read
   `refundable.allowed`. If false, keep today's refusal, with the reason
   (`"Paid by PayNow QR. Refund the customer directly."`).
3. If allowed: call new `requestRefund({orderRef, idempotencyKey:
"cancel:{orderId}"})`. On `requested|pending|succeeded`: run the existing
   guarded status update to `cancelled` (`cancel_reason 'vendor'`), plus
   `refund_requested_at`. On typed error: refuse the cancel and show it.
   qkit **does not write `payment_status`** here.
4. Refund outcome arrives through the existing
   `POST /api/paykit/payment-status` callback; the route reads the refunds
   array and writes the mirror.

Mirror: extend `qkit.payment_status` enum with `refund_pending`, `refunded`,
`partially_refunded`, `refund_failed` (migration + `src/lib/types.ts`
`PaymentStatus`). `confirmed → refund_pending → refunded|refund_failed`.
`refund_failed` puts a sticky banner on the cancelled card ("Refund failed:
{reason}. Refund in your {gateway} dashboard.") and a vendor Telegram alert via
merqo (fail closed, never blocking). Customer status page shows "Refunded" /
"Refund in progress".

Ordering decision (D5): cancel **after the refund request is accepted** (above,
recommended) vs **after the refund succeeds**. Accepted-then-cancel keeps the
board fast (Stripe card refunds settle in seconds; some rails take days) and a
failure stays visible on the cancelled order. Succeeded-then-cancel never shows
a cancelled order with money still out, but leaves a live card stuck for the
duration and needs a new "cancelling" state.

Other qkit checks:

- Idempotency key `cancel:{orderId}` makes a double tap or retry safe; paykit
  returns the same refund.
- Board-card rework (other session) keeps "paid orders can't be cancelled":
  this changes that rule for gateway-confirmed orders only, so the two
  sessions must agree on the button copy ("Cancel and refund S$x").
- Stock/revenue: a refunded order is excluded from revenue the same way a
  cancelled one is today; `refunded` is never counted as paid.
- `advanceOrder` and fulfillment transitions still never touch payment state
  (AGENTS.md rule kept).

## 8. Free vs Pro

Current: Free has no refunds; Starter/Pro unlock bookkeeping refunds (server
check + RLS `refunds_insert_own`).

Proposal:

| capability                          | Free                    | Starter | Pro |
| ----------------------------------- | ----------------------- | ------- | --- |
| connect gateway, per-order checkout | ? (D4)                  | yes     | yes |
| auto-confirm by webhook             | ? (D4, = P6 decision 4) | yes     | yes |
| refund via gateway API (dashboard)  | no                      | no      | yes |
| qkit cancel-and-refund              | no                      | no      | yes |
| manual bookkeeping refund           | no                      | yes     | yes |

Rationale: auto-confirm is the competitive gap vs HitPay booths and the
acquisition hook; API refunds are an operational convenience for vendors with
volume. Enforcement in `request_gateway_refund()` (plan read in SQL, not app
code) and in the kit API. qkit learns the gate from `refundable.reason =
'plan_required'` and shows "Upgrade paykit to cancel paid orders".

## 9. "PayKit never touches funds": both sides

AGENTS.md today: "PayKit never touches funds. Do not add a payment-provider
SDK, a webhook that moves money, or a real auto-verify integration." P6's
drafted (unapplied) amendment allows auto-verify but bans "a payout, transfer
or refund executed through a provider". This spec needs that ban narrowed to
"payout or transfer", with refunds allowed under conditions.

**For allowing API refunds**

- No custody: money goes from the vendor's balance to the payer, inside the
  vendor's own account, on the vendor's own gateway contract. paykit never
  holds, routes or settles it, and earns nothing on it.
- The vendor initiates every refund (dashboard click or cancel tap). paykit is
  a remote control for a button the vendor already has in their gateway
  dashboard; the action and amount are theirs.
- Refunds only reverse money paykit itself saw confirmed, capped at the
  confirmed amount by a DB guard. Strictly bounded, not open-ended payout
  power.
- It removes the main reason paid orders can't be cancelled, a real vendor
  pain, and closes the loop with auto-confirm. A half integration (we confirm
  your money automatically but you must refund by hand in another app) is
  worse UX than either end.

**Against**

- A refund call moves money. Even inside the vendor's account, a bug, a stolen
  kit key, or a compromised paykit server can now send real money out. Today
  the worst a paykit compromise does is mislabel a status; after this it can
  drain a vendor's gateway balance up to their confirmed takings. That is a
  categorical change in blast radius.
- Holding refund-capable credentials (or a Connect platform key that can act
  on every connected account) makes paykit a high-value target and raises the
  security bar (key rotation, KMS, audit, incident response) well above a
  solo-maintained kit.
- Singapore PSA "merchant acquisition service" applies "regardless of whether
  the service provider comes into possession of the money". Initiating refunds
  on a merchant's behalf may weigh more than reading payment events. P6 chose
  "no refunds through the gateway" as the conservative side for this reason.
- Stripe Connect (S1) makes paykit a platform with obligations to Stripe for
  connected accounts.
- Kit freeze and "sell before build": no paying vendor has asked for
  cancel-and-refund; auto-confirm alone (P6) captures most of the competitive
  value.

**Middle options**

- M1: ship P6 auto-confirm; keep refunds manual but deep-link to the exact
  charge in the gateway dashboard, then record it. qkit allows "cancel paid
  order" for gateway orders with a mandatory "I refunded in {gateway}"
  confirmation, mirrored as bookkeeping. Zero money movement.
- M2: API refunds only with a narrow restricted key the vendor creates
  (Stripe S2: refunds-only scope), per-refund cap (e.g. ≤ S$200), daily cap,
  and kill switch `PAYKIT_GATEWAY_REFUNDS=off`. Limits blast radius.
- M3: full design above.

Recommendation: decide D1 first. If yes, M2 limits (caps + kill switch) should
apply even under M3.

## 10. Owner decisions (open questions)

- **D1. Allow gateway-executed refunds at all?** Amend AGENTS.md to permit
  "a refund executed through the vendor's own connected gateway, initiated by
  the vendor, capped at the confirmed amount", still banning payouts and
  transfers. Or choose M1 (no money movement). Blocks everything below except
  M1.
- **D2. Regulatory.** Someone qualified confirms PSA position for (a)
  auto-confirm (P6, still open) and (b) vendor-initiated refunds via API.
- **D3. Stripe path: Connect Standard OAuth (S1) or vendor-pasted restricted
  key (S2)?** And is Stripe in scope now, or HitPay only (P6 decision 1A)?
- **D4. Plan gating** for connect + auto-confirm (= P6 decision 4) and
  confirm API refunds are Pro-only.
- **D5. qkit cancel order:** cancel when the refund is accepted (recommended)
  or only after it succeeds.
- **D6. Kit freeze.** Build now, or park until a paying vendor asks (the
  competitor-gaps doc's rule)? Suggest: P6 auto-confirm first; refunds behind
  it.
- **D7. Caps and kill switch** (M2): per-refund and daily caps, and an env
  kill switch, yes/no and values.
- **D8. No-show of a paid order:** keep refusing (this spec) or offer refund
  too.
- **D9. Landing this doc:** a builder PR into paykit to place it at
  `docs/superpowers/specs/`, or leave it here.

## 11. Phasing (if D1 = yes)

- G0 (pre-req): P6.3–P6.6 (connections, webhook, `apply_detected_payment`,
  HitPay checkout, observe → confirm). Unchanged.
- G1: `refunds` columns + guard change + `request_gateway_refund` /
  `apply_gateway_refund_event` + pgTAP (idempotency, over-refund under
  concurrency with in-flight rows, failed releases amount, never backwards).
- G2: HitPay refund executor + reconcile; sandbox verification of section 2.1
  questions first (kill the phase if PayNow refunds aren't API-capable).
- G3: paykit dashboard "Refund via HitPay" (Pro), failure UI.
- G4: kit API `POST /api/v1/refunds`, `refundable` on checkout read.
- G5: qkit enum + mirror + cancel-and-refund + banner + Telegram alert.
- G6: Stripe connection (S1 or S2), checkout, webhook, refunds.

Each phase is its own PR; schema phases update `supabase/migrations/` and
`src/lib/db-types/` (paykit) / `src/lib/types.ts` (qkit).

## 12. Testing

- pgTAP: refund guard with mixed statuses; idempotency; status never moves
  backwards; plan gate in SQL; refunds on `direct` rejected.
- Route tests: webhook signature (Stripe Connect routing by `event.account`),
  replay, refund event for unknown refund id ignored with 200.
- Executor tests with mocked fetch: timeout then read-before-retry finds the
  refund (no double post); 4xx → failed with code.
- qkit: cancel on direct-paid order still refused; on gateway order calls
  refund once with `cancel:{id}`; callback maps statuses; banner on failure.
- Sandbox E2E (HitPay sandbox, Stripe test mode): pay, auto-confirm, cancel in
  qkit, refund settles, mirror shows `refunded`.
