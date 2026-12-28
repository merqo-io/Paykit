# Data model

Moved from AGENTS.md. Tables, constraints and RLS rules for the `paykit` schema.

- `vendor_payment_config` (PK `vendor_id`): one payment config per vendor,
  reused across every kit/booth/store that vendor runs. Since 2026-07-22,
  `kind` (`'paynow'`|`'pointer'`) splits config into a generated PayNow QR
  (exactly one of `uen`/`mobile`, `payee_name` required) or a vendor's own
  BYO payment link/QR image (`label` required, exactly one of `url`/
  `qr_image_url`) — see `docs/superpowers/specs/2026-07-22-paykit-multi-
method-byo-design.md`. `payee_name`/`uen`/`mobile` apply only to
  `'paynow'`; `label`/`url`/`qr_image_url` only to `'pointer'`. The plan
  lives in `vendor_entitlements` below, not here: Pro gates refund tracking
  only, transaction history and revenue stats are both free; Free tier
  checkout is unlimited, no transaction-volume cap (see
  `docs/superpowers/specs/2026-08-15-paykit-pro-simplification-design.md`).
  `verification_method`
  is schema-reserved (`'manual'` only is ever written).
- `transactions`: one row per checkout, `status` `pending`→`claimed`→`confirmed`,
  `kit_slug` records which kit created it, `qr_payload` stored at creation for
  replay/audit.
- `bookings` (`0010_paykit_bookings.sql`): deposit-now/balance-later
  bookings for event-cart vendors (weddings, private events), instead of a
  one-shot checkout. Links up to two `transactions` rows by id
  (`deposit_transaction_id`/`balance_transaction_id`, both nullable — the
  balance one is only created once the vendor's ready to bill it, not at
  booking time). `status` (`pending_deposit`→`deposit_paid`→`fully_paid`,
  or `cancelled`) is kept correct by a Postgres trigger
  (`sync_booking_status()`, on `transactions`' own `status` turning
  `confirmed`) rather than app code, since a transaction can be confirmed
  via the bearer-secret API too, not just this dashboard. A `deposit_
amount_cents + balance_amount_cents = total_amount_cents` CHECK constraint
  enforces the split adds up. Reminders are dashboard-badge-only (no
  cron/notification infra exists in this repo, see `src/lib/booking-
status.ts`) — not a push. `rescheduleBookingAction` updates `event_date`/
  `balance_due_date` directly on the same booking (deposit-carries-forward —
  no new status value, since a `'rescheduled'` state would conflict with
  `sync_booking_status()`'s trigger logic). `cancelBookingAction` optionally
  files a refund against a linked transaction (reuses `refunds`, the same
  Pro/confirmed/ownership `with check` as `issueRefundAction`) but on its
  own never touches either linked transaction's own status.
  A vendor can remove a customer's details from a cancelled or fully paid
  booking with no `claimed` payment (`0037`,
  `remove_booking_customer_details()`): the name becomes "Removed", the phone
  is cleared, the linked inquiry's name, phone and message are cleared, and the
  payment screenshots are deleted, including those of a payment that was
  created but never linked to the booking (matched by `order_ref`). Amounts,
  dates, payments and refunds (including typed reasons) stay, as does a typed
  cancellation reason in the permanent `admin_audit` record. `customer_details_removed_at`, on the booking
  and the inquiry, is written only by that function. `booking_removal_check()`
  returns what the confirm dialog warns about.
- Inquiry retention (`0038`, `purge_unbooked_inquiries()`, daily): an inquiry
  with no `booking_id` is deleted 12 months after it was sent, whatever its
  status. Linking is best effort, so an inquiry whose link failed, or whose
  booking was typed in by hand, is deleted too. Accepted: the booking keeps the
  customer's details; only the inquiry copy and its terms acknowledgment go.
- `refunds` (Pro only): bookkeeping ledger row against a `confirmed`
  transaction — no real money movement.
- `vendor_entitlements` (`0028`): cache of merqo's per-vendor entitlement,
  keyed by `vendor_id` (FK to `auth.users`, cascade). Columns: `tier`
  (`free`|`paid`), `founder`, `stats_window`, `event_pass_starts_at`/
  `event_pass_ends_at`, `valid_until`, `issued_at`, `updated_at`. Own-row
  `select` policy, no client write grant; the only writer is the
  service-role-only `apply_vendor_entitlement()`, whose `issued_at` guard
  makes a stale or replayed push a no-op. `vendor_is_entitled()` is the single
  gate (paid and unexpired, or an event pass running) read by the refunds
  insert policy and `enforce_refund_total()`. `0029` seeded a paid row
  (`valid_until` null, `issued_at` epoch) for every vendor that was on `pro`,
  then dropped `vendor_payment_config.plan`; `0030` dropped `pricing`.
- `kit_api_keys`: one hashed bearer secret per calling kit, service-role only
  (no RLS policy grants any access to `authenticated`/`anon`).
- `admin_audit` (`0006_paykit_admin.sql`): one row per admin- or
  vendor-initiated action worth reconstructing later (a vendor's own `record_refund`, see `recordAudit()` in
  `src/lib/admin-audit.ts`; the retired `set_vendor_plan` and `set_pricing`
  labels remain so old rows still render). RLS is admin-read-only; the service-role
  client can `select`/`insert` but not `update`/`delete`
  (`0009_paykit_admin_audit_immutable.sql`) — the app never touches a row
  once written, and closing off `update`/`delete` at the grant level means
  a compromised service-role key still can't rewrite history. **Retention:
  keep `admin_audit` rows for 5 years**, matching IRAS's record-keeping
  norm for a small Singapore business; no archival/purge job exists yet —
  this is the stated policy so retention isn't decided ad hoc later.
- `payout_change_history` (`0036`): one row per first set-up or real change to
  a vendor's payment details, written only by a security-definer trigger.
  Identifiers are masked (PayNow last 4, a link's host, nothing for a QR
  image). A vendor reads their own rows; no role, service role included, can
  insert, update or delete, as for `admin_audit`. Rows cascade with the auth
  user, like the vendor's other rows. The same migration makes a change by the
  `authenticated` role (`kind`, `uen`, `mobile`, `payee_name`, `label`, `url`,
  `qr_image_url`) need a sign-in from the last 15 minutes (`amr` claim,
  SQLSTATE `PKR01`), revokes vendor `DELETE` on `vendor_payment_config`, and
  adds restrictive Storage policies so a QR image path used by the vendor's
  config or checkouts cannot be overwritten or re-uploaded. The first set-up
  and the service role are not gated. A "sign-in" is a primary method only
  (`password`, `oauth`, `otp`, `magiclink`, `recovery`, `sso/saml`), never a
  second factor.

  Known limits:
  - A session holder who can change the account password without
    re-authenticating can then sign in afresh. This depends on the Supabase
    project's password-change settings.
  - A signed upload URL minted before the image is saved may still overwrite it
    for up to 2 hours (unverified).
  - Telegram alerts come from the dashboard action only. A direct API change
    shows in the history and the Home notice.

- `vendor_prefs` (PK `vendor_id`): dashboard UI state, currently just
  `tour_seen_at` (nullable; set for vendors who saw the retired tour, now
  read as "already onboarded"), `onboarding_dismissed_at` (nullable; the
  vendor hid the Home setup checklist) and `qr_previewed_at` (nullable; first
  time the vendor saw the live QR preview). A missing row means none of these
  apply. Deliberately separate from
  `vendor_payment_config`, which stays payment-config-only per its own
  column contract above.
- `payment_evidence` (`0022_payment_evidence.sql`): one row per transaction
  and `kind` (`'screenshot'` today) with the file's path in the private
  `paykit-payment-proofs` bucket, its sha256 and a `detail` JSON. A calling
  kit attaches the screenshot to `POST /api/v1/checkout/{id}/claim` as a
  multipart `proof` file and reads it back with
  `GET /api/v1/checkout/{id}/evidence`. After the claim answers, the amount
  is read out of the screenshot on the server with Tesseract and stored as
  `detail.amount_match`. A vendor reads their own rows through the
  transaction; only the service role writes. Evidence is a hint for a person
  and never changes a transaction's status. `ocr-data/` and the
  `outputFileTracingIncludes` entry in `next.config.ts` must stay together:
  without the entry the check fails silently on Vercel.
- RLS: a vendor reads/writes only their own `vendor_payment_config`; reads
  (not writes) only their own `transactions`; reads/inserts `refunds` only for
  their own confirmed transactions while entitled to Pro; reads/writes only their own
  `vendor_prefs` row; reads/inserts their own `bookings` rows and updates
  only `status` (to `cancelled`, enforced by a trigger) and the two dates, with
  no delete; the two transaction-id link columns are
  service-role only (same self-escalation-shaped reasoning as the
  entitlement cache's no-client-write grant, the policy only checks `vendor_id`, so an unrestricted grant
  would let a vendor repoint a booking at another vendor's transaction).
  The cross-kit API (`/checkout`, `/claim`, `/confirm`) is service-role +
  bearer-secret, server-only.
