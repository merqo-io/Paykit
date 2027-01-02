# lib

Shared payment logic, database access and boundary validation. Route handlers and
server actions provide caller identity; database grants, RLS and constrained RPCs
provide authorization.

## Contracts

- `nav.ts` is the dashboard's single nav config (key, label, icon, href, tier, placement, `showWhen`) plus pure helpers (`navItems`, `isActivePath`, `isLocked`). The phone tab bar, the `lg` rail and the More sheet all read it; `nav.test.ts` covers it.

- `schemas.ts` validates dashboard forms and actions; `api-schemas.ts` validates
  the peer-kit API. `removeCustomerDetailsInputSchema` checks the booking id for
  removing a customer's details. Monetary values are integer cents. `types.ts` is a type-only barrel over `db-types/`, which mirrors the
  migration schema and RPC signatures: `database.ts` holds the `Database`
  interface, and `vendor.ts`, `payments.ts`, `bookings.ts`, `admin.ts` and
  `json.ts` hold the row types and aliases it uses.
- `checkout.ts` creates and renders a transaction through `payments/provider.ts`.
  A replay of the same kit and order reference must match the vendor, amount,
  checkout kind and payload; a conflicting replay fails. A new checkout
  stores the caller's optional `expiresAt`; a replay keeps the first. An
  optional `paymentReference` becomes the PayNow bill number instead of the
  order reference; a replay that differs only in that bill number returns the
  stored checkout.
  `checkout-kind.ts`
  reads persisted display identity without guessing an unknown legacy pointer.
  Its `samePayNowIgnoringReference` compares two PayNow payloads while
  ignoring the bill number, the 26/04 expiry, payee-name sanitising and CRC.
  Its TLV parser now lives in `payments/tlv.ts`.
- `checkout-lookup.ts` — `toLookupResponse(row)`: maps a `transactions` row to
  the `GET /api/v1/checkout?order_ref=` wire shape, building `view` from the
  stored snapshot through `checkoutKind`, and passes `vendor_id` and
  `expires_at` through. Also holds the fallback label for a link
  stored without one.
- `tx-state.ts` defines claim, unclaim and confirm transitions. Confirmation
  cannot be undone by unclaim. Routes use conditional writes and re-read a
  concurrent winner; returned or rejected write failures are not success.
- `qkit-readers.ts` exports `QKIT_READER_KITS`, the kit slugs (only `qkit`) allowed to read
  vendor config and booking status; any other valid kit key gets 403.
- `kit-auth.ts` verifies peer-kit bearer secrets, records failures without logging
  credentials and touches last-use metadata best-effort. Ambiguous duplicate
  active keys fail closed. A per-IP limit of 300/min (`kit-auth:${ip}`) and a
  64-character kit slug cap both run before any key lookup, to bound bearer-key
  guessing and `auth_failures` growth. Their denials are logged to the console
  only, not to `auth_failures`. The limit counts every attempt and fails open so
  a limiter outage never locks every kit out. `merqo-auth.ts` separately
  authenticates hub metrics and provisioning routes.
- `proof-file.ts` — the payment screenshot a kit may attach to a claim:
  `PROOF_BUCKET`, `PROOF_MAX_BYTES`, `sniffImageType(bytes)` (JPEG, PNG or
  WebP by the file's first bytes, never by the declared type) and
  `readProofFromRequest(request)`, which returns no proof for a request that
  is not multipart, and a 400 or 413 for a bad one. `readProofFile(file)`
  applies the same checks to a file already in hand (the pay page's server
  action). No database access.
- `proof-storage-cleanup.ts` — `drainProofDeletions(supabase, limit)` removes
  the Storage objects queued in `proof_storage_deletions` (filled by a trigger
  on `payment_evidence` deletes, migration 0032), skips and clears queue rows whose path a live
  evidence row still uses, clears the rows that
  succeeded and counts an attempt on the rest (capped at 5). Never throws;
  returns `{ removed, failed }`, plus `incomplete: true` when the run stopped
  early. Called by `/api/cron/proof-storage-drain`, which answers 500 for either.
- `merqo-auth.ts` also exports `cronBearerOk` (constant-time `CRON_SECRET` check).
- `ledger-proof.ts` — `transactionIdsWithProof` (which ledger rows have a
  screenshot, via the vendor session) and `loadVendorProof` (ownership check,
  then `loadCheckedEvidence`) for the dashboard Payments ledger and confirm page; a stored screenshot that cannot be signed is `unavailable`, not missing.
- `vendor-transition.ts` - `applyVendorDecision` confirms or declines one of the vendor's own transactions from the dashboard, taking its status moves from `tx-state.ts`; `decideTransaction` is the same move for an already-scoped row, shared with the `vendor-decision` kit route (audit `by: "vendor_kit"`, where a failed update is `unavailable`). Unlike the other kit routes, which answer 200 for a no-op, a status it cannot move from (such as expired) is `not_allowed`; a lost race that already reached the target status is `ok` with no second audit row or callback. `guarded-transition.ts` - `applyGuardedTransition`: the guarded update, audit row and kit callback shared by `conditionalTransition` (scoped by `kit_slug`) and `decideTransaction` (scoped by `vendor_id` from the dashboard, `kit_slug` from a kit). `accept-warning.ts` - `acceptWarning`: why accepting a payment deserves a second look, shared by the confirm page and the evidence API. `vendor-transaction.ts` - `requireOwnTransaction` reads one of the vendor's rows or 404s. `amount-hint.ts` - the "Amount found" line shown beside a screenshot, and `amountHintTone`, its success or warning text colour, and `DUPLICATE_UNCHECKED_WARNING`, shared by the confirm page and the ledger's screenshot dialog.
- `payment-evidence.ts` — `storeScreenshotEvidence(supabase, tx, proof)`
  uploads to a fresh `{vendor_id}/{transaction_id}/{uuid}` object per attempt
  (readers use the row's `storage_path`; older rows keep the two-part path) and upserts the transaction's
  one `payment_evidence` row; it returns false on any failure and the claim
  route then refuses the claim. When the row write fails, it removes the object it just uploaded;
  a replaced screenshot's old object is queued by the trigger. `loadCheckoutEvidence(supabase, tx)` builds
  the evidence response: a 300-second signed link, the oldest other
  transaction of the same vendor with the same hash, and `amount_match`
  from the row's `detail` (null until something writes it). `loadCheckedEvidence` returns the same plus `duplicateUnchecked` and `proofUnsigned`, which the kit evidence route does not expose.
- `proof-ocr.ts` — `recognizeText(image, mode)`: reads the text out of an image
  with Tesseract in this process, using the repo's own `ocr-data/` language
  file. `mode: "highContrast"` reads a copy enlarged to 3200px with its
  contrast stretched (`sharp`) as sparse text, which is what reads PayLah's history screen
  (large amount, small raised cents). Reads the image header first and refuses one with no dimensions or more than 25 megapixels, and every `sharp` call carries the same input limit, so a small file cannot decode to gigabytes. Stops its worker when done, on failure, and after 20 seconds. Its
  bare imports of `bmp-js`, `zlibjs`, `wasm-feature-detect` and
  `tesseract.js-core` are deliberate: the worker thread loads them by name,
  and the imports are what put them in the deployed function.
- `proof-amount-check.ts` — `amountInText(text, cents)` (pure: the amount as
  a complete two-decimal figure, so `5.50` is not found inside `15.50`),
  `amountInRaisedCentsText(text, cents)` (the same, also taking a dash for the
  point, as the high-contrast read returns "8-50"; never a dash inside a date),
  `checkProofAmount(supabase, tx, proof)` (reads the screenshot, falls back to
  the high-contrast read when the plain read finds no amount, and writes
  `detail.amount_match` on the evidence row matched by transaction and file
  hash; writes nothing when the image cannot be read) and
  `scheduleProofAmountCheck(...)`, which runs it with `after()` once the
  claim's response is sent, and only when the vendor is on a paid plan.
- `free-limits.ts` — the Free-plan windows in one place: `isPaidPlan(plan)`
  (an unreadable plan is not paid), `FREE_LIST_DAYS` and `freeListCutoff()`
  for the 30-day transaction list, `freeRevenueWindow()` (Singapore midnight
  bounds for today and yesterday) `sumFreeRevenue()` (the Singapore calendar date of a timestamp comes from the shared `sgDayKey`)
  that reports and earnings also use to bucket days and months.
- `pay-token.ts` — the hosted pay page's token: `derivePayToken(transactionId)`
  (HMAC-SHA256 of the id under `PAY_TOKEN_SECRET`, as 43 base64url characters,
  with the sha256 hex to store; the same id always gives the same token),
  `hashPayToken`, `payTokenMatches(token, storedHash)` (constant time; false
  for no stored hash), `payTokenSchema` (the shape check) and `payTokenKey`
  (a prefix of the hash, used in rate-limit keys so the token itself is never
  written there).
- `return-url.ts` — `kitReturnUrl(raw, registeredOrigin)`: the address a pay
  page may send a customer back to, or null. Compared as parsed origins
  against the kit's `return_origin`, never as text; no credentials, https
  only (http on localhost outside production), at most 2000 characters. It
  returns the parsed URL's own serialisation.
- `claim.ts` — `claimTransaction(supabase, row, proof, audit)`: the claim
  itself, for the endpoint and the pay page alike. Stores the screenshot
  before the claim commits, moves `pending` to `claimed` with a guarded
  update (also filtered by `audit.scopedKitSlug` when the caller is a kit),
  writes the audit row and schedules the callback, the booking claim alert and, for a Pro or Event Pass vendor only, the amount
  check (an unreadable plan counts as Free). An
  already claimed or confirmed transaction is answered as it stands.
- `booking-claim-alert.ts`: `scheduleBookingClaimAlert(supabase, tx)` tells the
  vendor by Telegram (`sendVendorAlert`, after the response) that a booking
  deposit or balance was reported as paid. Only for payments `bookingIdOf`
  matches; a calling kit alerts its own vendors. The customer's name is read
  from the booking by id and vendor, and reads "A customer" when it cannot be.
  `bookingClaimAlertText` is plain text with no link.
- `hosted-pay.ts` — `loadHostedPayment(supabase, id, token)`: the one read of
  a transaction on a caller's say-so alone. Not found for a bad id or token,
  an unknown id, a transaction with no pay page or another token; the same
  answer for all, and the payment it returns carries no vendor id, order
  reference or kit name, only the seller's public name (`sellerName`: the
  PayNow payee name, else the inquiry form's business name) and the
  transaction's `expiresAt`. Its `isHostedExpired(status, expiresAt)` lives in
  `hosted-expiry.ts` (no server imports, so the client pay panel can use it) and
  is true only for a pending payment past its expiry; claimed, confirmed and
  no-expiry rows never expire.
  `isWellFormedHostedRef(id, token)` is the shape check
  callers run first, so a malformed link never reaches the limiter or the
  database. `hostedPayAllowed` counts a page action per address and per token
  and answers `allowed`, `limited` or `unavailable` (the limiter could not
  answer; still denied, but not reported as too many tries).
  `wasDeclinedByVendor(supabase, id)` reads `payment_audit` so the pay page can still warn of a seller's decline after a reload; call it only after the token has matched. It answers null when the read fails.
- `payment-status-callback.ts` — `notifyKitPaymentStatus(tx)` posts
  `{ order_ref, transaction_id, status }` to the `callback_url` of the kit
  that owns the transaction (`transactions.kit_slug`), with
  `Authorization: Bearer <callback_secret>`, both read from `kit_api_keys`.
  Best effort: a kit with neither column set is skipped silently, a kit with
  only one set is skipped with a log line, an address that is not plain https
  (or carries credentials) is refused and nothing is thrown. A request error is
  logged by name only, since its message can quote the secret. Each attempt is
  abandoned after 5 seconds. A timeout, network error, 408, 429 or 5xx is tried
  again after 1 second and then 3 (at most three attempts, 19 seconds of sending
  and waiting); any other 4xx is not. Before each retry the transaction's status
  is re-read and that is what is sent; a missing row stops the retries, and a
  failed read skips that attempt. `recordOpsEvent` gets one
  `payment_callback_failed` per callback that could not be delivered, with the
  last failure as its code (`http_<status>`, `timeout` or `network_error`), or
  `callback_lookup_failed` (the `kit_api_keys` read failed),
  `callback_invalid_url` (the address was refused) or
  `callback_config_incomplete` (only one of the two columns is set).
  `schedulePaymentStatusCallback(tx)` registers it with
  `after`, so it runs once the response has gone out. The body is a hint: the
  receiving kit reads the status back with `GET /api/v1/checkout?order_ref=`.
- `inquiry-schemas.ts`: Zod for booking inquiries: `inquiryFormSettingsSchema`
  (business name, an `https://` terms link and version set together or not at
  all), `publicInquirySchema` (the public form; same limits as migration
  `0025`), `publicIdSchema` (16 lowercase hex) and `inquiryStatusUpdateSchema`
  (only `contacted` or `declined`; `converted` is set by conversion).
- `inquiries.ts`: the public form's server side, on the service client:
  `loadPublicForm(supabase, publicId)` (enabled forms only; a null form for
  anything else, `ok: false` for a failed read), `inquiryAllowed(supabase, ip, publicId)` (`INQUIRY_LIMITS`: 5 per
  address per 10 minutes, then 30 per form per hour; fails open with the
  limiter), `submitInquiry(supabase, form, input, now?)` (refuses
  `terms_required`, snapshots the terms from the server-read form, alerts
  after the insert), `MIN_FILL_MS` and `formRenderedAt()`.
- `inquiry-alert.ts`: `sendInquiryAlert(vendorId, name, eventDate)` sends
  through `sendVendorAlert` (merqo's `POST /api/merqo/notify-vendor` with
  `MERQO_CUSTOMER_SECRET`); never throws, sends nothing without the secret. `inquiryAlertText` is plain text
  with no link, so a forged inquiry cannot put one in front of the vendor.
- `inquiry-inbox.ts`: vendor-session reads: `getInquiryForm`,
  `listOpenInquiries` (newest first, converted left out, open
  and declined capped apart, null on a failed read), `getInquiry`,
  `getInquiryForBooking`.
- `inquiry-link.ts`: `linkInquiryToBooking(vendorId, inquiryId, bookingId)`,
  `server-only`: marks an unlinked inquiry converted, on the service role,
  after checking the booking is the same vendor's. Kept out of the
  `"use server"` actions file so it is never callable from a browser.
- `phone-links.ts`: `whatsappLink(phone)`: a `wa.me` link, adding 65 to a
  bare 8-digit Singapore number.
- `rate-limit.ts` calls the database fixed-window limiter after authentication.
  The checkout `order_ref` lookup has its own, higher limit
  (`CHECKOUT_LOOKUP_LIMIT`), which `securityStats` applies to its windows.
  `rateLimit` fails open: a limiter failure permits the request and logs
  degradation. `rateLimitStrict` fails closed and is used by `hosted-pay.ts`
  (the public pay page) and the kit claim route, so a limiter outage cannot let
  claim traffic through unbounded; both are built on `rateLimitCheck`, which
  returns `ok`, `limited` or `error` for callers that must tell a denial from
  an outage; every other route (checkout, confirm,
  unclaim, evidence, inquiries, kit auth) uses `rateLimit`. `clientIp` trusts
  only proxy-set headers, in order `x-vercel-forwarded-for`, `x-real-ip`, then
  the last `x-forwarded-for` hop (the first hop is client-supplied and
  spoofable). The IP is a fairness key, never authorization. Migration 0019
  prepares the bounded atomic implementation. Pending migrations require real
  database validation.
- `payment-config-row.ts` builds the full `vendor_payment_config` row from a validated input, used by the dashboard save action.
- `payment-audit.ts` appends real checkout transitions (`recordPaymentAudit(supabase, { transactionId, kitSlug, action, detail })`); idempotent no-ops add no
  transition row. `admin-audit.ts` records administrative and vendor operations
  without exposing its helper as a remotely callable Server Action.
- `payment-transition.ts` - `runTransition(request, params, spec)`: the pipeline shared by the claim, unclaim, confirm and vendor-decision routes (kit auth, per-action rate limit, id check, optional body read, kit-scoped row read), then the spec's `apply`; a successful transition revalidates the dashboard layout so the Payments badge recounts. `conditionalTransition` builds the `apply` for unclaim and confirm: a guarded update, a recheck when it matches no row, then audit and callback.

## Reads and reports

`bookings.ts` `searchBookings(vendorId, {q, status, page, pageSize})` returns `{ok:true, rows, total}` or `{ok:false}`; a page past the end (PGRST103) is an empty page with the exact total, and `listBookings` was removed (`listAllBookings` stays).

`transactions.ts` and `bookings.ts` read vendor-owned records with the session
client; `queryTransactions(vendorId, query)` returns one filtered page (window, status, search) with an exact count; Free callers get their window from `resolveListRange` in `free-limits.ts`,
`hasConfirmedTransaction` head-counts any confirmed payment for the onboarding checklist, and `countTransactionsBefore` counts hidden older rows (both service role, since RLS hides older rows from Free) (claimed ones are shown, so not counted) and `listConfirmedBetween`
reads a bounded window for the Free totals; `claimedTxCount` is the head-only RLS-scoped count behind the Payments badge, `claimedTxSummary` an RLS-scoped count and SGD-cent total of claimed (awaiting
confirmation) transactions and `confirmedTotals` this month's and today's confirmed takings net of refunds from one read, both for the dashboard home. All three, and `hasConfirmedTransaction`, return `null` when a read fails, so an outage is never shown as zero. `read-all-rows.ts` follows ordered numeric ranges to an empty page and rejects
partial collections on later errors; it does not provide a transaction snapshot.
`list-all-users.ts` paginates auth users and reports its safety ceiling as failure.
`admin-data.ts` performs the team console's service-role reads for the Overview,
the vendor list (`listVendors`), the Overview's attention list and status counts (`vendorTriage`, which shares the list's read and health rules) and one vendor (`loadVendor`); callers must apply
the admin gate first. `admin-attention.ts` words why a vendor needs attention or is stuck, from the numbers the health rule uses. `admin-activity.ts` reads `admin_audit`: `listAudit`
filters, counts and pages in SQL, and only allowlisted amounts, dates and flags
from `detail` are ever shown. `admin-stalls.ts` reads stall names from
`merqo.vendor_profile` with a plain select, so nothing is created. A failed read
there is logged and shown as a notice, with payee name, button label or email
standing in; local Supabase does not expose the `merqo` schema, so names fall
back there.
`admin-manifest.ts` declares the portal's (empty) sections and capabilities and
labels every audit action. `load-failed.ts` is a page's catch for a failed read
that still lets `notFound` and redirects through.

`metrics.ts`, `merqo-vendor-activity.ts` and `merqo-vendor-metrics.ts` derive hub
payloads (the last one net of refunds and limited to today on Free);
`merqo-paynow-id.ts` normalizes the vendor PayNow proxy merqo uses for trial dedupe.
`merqo-overview.ts` reads and builds the optional `overview` of the vendor-metrics
response, returning null when any read fails.
`ops-events.ts` holds `recordOpsEvent(supabase, e)`, which writes one
`ops_events` row and never throws, and `summarizeIncidents(supabase, vendorId,
sinceHours = 72)`, which groups written events with claims still `claimed`
past their `expires_at` (`payment_claim_stuck`, code `expired`) into
`incidents` per kind and the 10 newest `recent`; it throws on a failed read.
`merqo-vendor-status.ts` resolves a known auth user to that user's config.
`refunds.ts` `listRefundedCents(vendorId)` pages through the vendor's refunds
(RLS plus a vendor filter on the joined payment) and sums them per transaction;
it throws on a failed read so no total passes gross off as net. Report, chart,
Free summary and Home totals are net of refunds, counted against the period of
the payment (payment counts include refunded payments).
`vendor-health.ts` owns triage bands. `revenue-report.ts` groups confirmed
transactions by Singapore day; `earnings-report.ts` groups booking revenue by event date,
falling back to the transaction's Singapore creation date for unlinked checkouts. These are revenue
records, not profit or tax submissions. `earnings-csv.ts` escapes customer text
that could become a spreadsheet formula (via `@merqo/ui`'s `csvCell`, plus a guard for formulas behind leading whitespace).

`cancelled-booking.ts` labels an unpaid payment of a cancelled booking:
`paymentLabelStatus` turns only `pending` into `cancelled`, and
`readCancelledPaymentIds` finds those payments by their
`booking:<id>:deposit|balance` reference in one RLS-scoped query (none on a
failed read).

`booking-pay-link.ts` holds the neutral pay page titles of booking payments and
rebuilds their `/pay` paths from the derived token (`readBookingPayPaths`, null
where the stored hash does not match; server only). `hosted-booking.ts`
(`readHostedBookingState`) tells the public pay page whether an unpaid booking
payment's booking is cancelled or unreadable. `booking-qr.ts`
(`displayQrPayload`) gives a booking payment's PayNow payload a current expiry
date for display on `/pay` and the booking page; the stored row is untouched.

`booking-status.ts` provides dashboard-only due badges, counted in Singapore
calendar days. `plan-view.ts` derives
the Free/Pro label (a local map, because `@merqo/ui`'s `tierLabel` is client-only) and transaction-count copy; the plan page renders merqo's
catalog separately. `merqoBaseUrl()` comes from `@merqo/ui/kit-api` (`MERQO_BASE_URL`,
default `https://www.merqo.io`), shared by the merqo callers. `vendor-entitlement.ts` reads the
entitlement cache merqo pushes (`resolvePlan`, `readVendorPlan`,
`readAllVendorPlans`), and `merqo-entitlement-contract.ts` is the Zod schema of
that push, copied from merqo. Refund tracking is Pro-gated bookkeeping, not money
movement. Migration 0020 prepares serialized cumulative-refund enforcement;
mocked tests do not verify its database locking.

## Session and shared profile

`vendor-session.ts` establishes the vendor session and current legal acceptance.
`admin.ts` establishes team authorization. `legal-gate.ts` validates merqo's
legal-status response and caches it briefly; lookup failures fail closed, except
that a cached current acceptance under 24 hours old stands when merqo gives no
answer, and a cache write failure is logged and ignored. `legalStatus` tells a stale acceptance
from a failed check (recent `is_current=false` row, 30 s clock skew allowed;
the row read opts out of Next fetch memoization so it sees the fresh upsert), and
`requireCurrentLegalAcceptance(email, returnTo?)` sends an outage to
`/legal/accept?reason=unavailable` and a stale acceptance to
`/legal/accept?next=<returnTo>`. `getVendorSession(returnTo?)` forwards the
optional retry path.
Sheet feedback/support actions use an inline session check to return an error
instead of redirecting an open dialog.

`merqo-rpc.ts` is the typed cross-schema RPC boundary used by shared profile,
feedback and support adapters. `merqo-vendor-profile.ts` uses field-specific
patches: omitted columns stay unchanged and empty social links clear links.
`onboarding.ts` derives the Home checklist's step state and visibility from
plain inputs (payment config kind, `qr_previewed_at`, a confirmed payment,
`onboarding_dismissed_at`, `tour_seen_at`); `tour_seen_at` now only means
"already onboarded under the retired tour". The confirm-payment step copy says
PayKit never holds your money. `tour-prefs.ts` holds the legacy
best-effort `tour_seen_at` stamp and has no caller.

## Storage and shared UI

`image-upload-adapter.ts` uploads images and contains best-effort cleanup.
`qr-image-cleanup.ts` accepts only supported public buckets and the current
vendor's object folder, including when called with the service-role client.
External URLs and other vendors' objects are never deletion targets.
Deferred QR uploads occur on Save; failed saves clean up unused uploads.
Uncertain network outcomes are not proof that a metadata write did not commit.
The config form uploads a QR image to `vendor-images`; `booth-images` stays in
the cleanup's list for images uploaded earlier through QKit's booth form.

`return-to.ts` holds `familyReturnUrl`, which decides whether a `return_to`
query value may be shown as a way back to another merqo app: an https address
on `merqo.io` or a subdomain of it, with no credentials and no port (plus
http on localhost outside production). Anything else reads as no address.
`pathWithReturnTo` rebuilds a page's own path with only a checked
`return_to`, `pathWithSearch` rebuilds a page's path with its current query so
dashboard pages can pass it to `getVendorSession` as the return destination, and `loginRedirectPath` builds `/login?next=` for a signed-out
visitor, keeping `next` only when `safeNextPath` accepts it (same origin once
parsed; no whitespace, control characters, backslashes or encoded `//`; shared
with the login page and `/auth/callback`);
`getVendorSession` uses it so a deep link survives sign-in.
It is separate from `@merqo/ui`'s `safeRedirectPath`, which accepts only a
path on this app.

Redirect validation and image resizing come from `@merqo/ui`; there are no
local `safe-redirect.ts` or `image-resize.ts` copies. `utils.ts` holds local
the `pctChange` helper and the `callHandler` adapter (form label and error classes come from `@merqo/ui`); `brand-mark.ts` holds the icon-route mark options.
`env.ts` exposes required public configuration. The `supabase/` README explains
session/service client separation; `payments/` explains checkout builders.

## Parent

[PayKit](../../README.md)

`money.ts` converts form dollars into integer cents for booking/refund actions; their schemas validate range and finite values. It delegates to the shared `dollarsToCents` and returns `null` for blank, invalid or file values; the schemas coerce that to 0 and reject it with the same "Enter a valid ... amount." message.

`nonce-prefixes.ts` holds the nonce route list (including `/login` and `/reset-password`, whose layouts force dynamic rendering), while CSP source lists and theme props come from `@merqo/ui`; `columns.ts` lists the columns each table read selects; `admin.ts` also requires `aal2` in `requireAdmin()`.

The profile name schema message reads "Business name is required".

`kit-auth.ts` passes no `slugLimit`: the shared verifier's per-slug bucket counts failed attempts only (since `@merqo/ui` 0.44.1), so a valid key is never blocked. `payment-status-callback.ts` logs the kit slug and transaction id when a kit has an invalid `callback_url`.

Removed or made module-private by the knip sweep: the unused `z.infer` `*Input` types in `schemas.ts` and `inquiry-schemas.ts` (deleted), `MAX_INPUT_PIXELS`, `WrittenKind`, `ServiceClient` and `VendorActivityMetric`. `metrics.ts` takes `MS_PER_DAY` from `utils.ts`.

`landing-nav-user.ts` is the public-page nav identity: `landingNavUser(supabase, user)` reads the stall name through `getOrCreateVendorProfile` and maps it with `toNavUser`; a failed lookup falls back to the auth user's name or email. Covered by `landing-nav-user.test.ts`.

`recent-sign-in.ts` reads the verified `amr` claim and applies the database's 15-minute recent sign-in rule, for what the vendor is shown only.

`payout-history.ts` reads `payout_change_history` (a failed read is `ok: false`, never an empty list) and words the masked method and the change alert.

`vendor-alert.ts`: `sendVendorAlert(vendorId, message)` posts plain text to merqo's vendor Telegram bot with a 5 s timeout and never throws; the inquiry, booking payment claim and payment-change alerts use it. `postToMerqo` is the bearer-secret request it shares with `vendor-telegram.ts`.

`vendor-telegram.ts`: status (`linked`, `unlinked`, `unknown`), connect link, test message (a fixed message: `sent`, `not_linked` or `failed`) and disconnect for the vendor's Telegram connection, which all merqo kits share. Disconnect deletes the `merqo.vendor_telegram` row with the service client, so it takes only the signed-in vendor's id.

`with-logging.ts`: `withLogging` wraps a route handler and logs its request id, method, path, status and duration, never the query string, headers or bodies.
