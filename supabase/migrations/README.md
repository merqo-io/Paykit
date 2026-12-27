# migrations

## Purpose

SQL schema for the `paykit` schema in the shared merqo Supabase project —
tables, RLS policies, RPCs, and grants, applied in order.

## Contents

- `0001_paykit_core.sql` — `vendor_payment_config`, `transactions`, `refunds`, `kit_api_keys`, `tx_count_this_month()`, base RLS + grants.
- `0002_feedback.sql` — vendor feedback (NPS) submission plumbing.
- `0003_paykit_multi_method.sql` — adds the `pointer` payment-method kind (a vendor's own link/QR image) alongside `paynow`, with the kind-shape CHECK constraint.
- `0004_vendor_feedback_backfill.sql` — backfills existing feedback rows into the cross-kit `merqo.vendor_feedback` convergence table.
- `0005_paykit_vendor_prefs.sql` — `vendor_prefs` (`tour_seen_at`, the retired tour's state, now "already onboarded").
- `0034_vendor_prefs_onboarding.sql` — `vendor_prefs.onboarding_dismissed_at` and `qr_previewed_at` for the Home setup checklist; no policy change.
- `0035_transactions_free_window.sql`: replaces `transactions_select_own` so a vendor reads own rows from the last 720 hours (the Free 30-day window), any own `claimed` row, or everything when `vendor_is_entitled()`. Closes direct PostgREST reads of full history by Free vendors; service-role readers are unchanged.
- `0006_paykit_admin.sql` — `admins` (allow-list) + `is_admin(uid)` + `admin_audit`, backing the merqo-team `/admin` console's gate and audit trail.
- `0007_paykit_checkout_idempotency.sql` — unique constraint on `transactions (kit_slug, order_ref)`, so a retried `POST /api/v1/checkout` call can't create a duplicate pending transaction.
- `0008_paykit_pricing.sql`, created the single-row `pricing` table; dropped by `0030`.
- `0009_paykit_admin_audit_immutable.sql` — revokes `UPDATE`/`DELETE` on `admin_audit` from `service_role` (remaining schema privileges removed by `0019`) — the app only ever inserts, so this closes off tampering at the grant level, independent of RLS (which never binds `service_role`).
- `0010_paykit_bookings.sql` — `bookings` (deposit-now/balance-later event-cart bookings), linking up to two `transactions` rows by id (`deposit_transaction_id`/`balance_transaction_id`). `sync_booking_status()` is an `after update of status on transactions` trigger that flips a linked booking to `deposit_paid`/`fully_paid` once its transaction(s) confirm, regardless of which path (dashboard or bearer-secret API) did the confirming. RLS mirrors `vendor_payment_config_own`; the two transaction-id columns are excluded from the vendor's own `INSERT`/`UPDATE` grant (same instinct as `plan` in 0001) since the policy only checks `vendor_id`, not that the linked transaction is actually this vendor's own.

- `0011_paykit_payment_audit.sql` — `payment_audit`, an immutable (grant-level `UPDATE`/`DELETE` revoked from `service_role`, same treatment as `0009`) audit trail for the payment-lifecycle API (`checkout_created`/`claimed`/`confirmed`/`unclaimed`), attributed by `kit_slug` rather than a human `auth.users` actor — kept as its own table rather than widening `admin_audit`'s `admin_id not null` semantics, since the bearer-secret routes have no signed-in session.
- `0012_paykit_rate_limit.sql` — `rate_limits` + `check_rate_limit()`, a DB-backed fixed-window limiter ported from QKit's own `0017_rate_limit.sql`/`0036_rate_limit_cleanup.sql` (index-backed probabilistic cleanup, not an unindexed `DELETE` on every call). `EXECUTE` was explicitly granted to `service_role`, but inherited PUBLIC execution remained until `0019`; the intended caller is the trusted server-to-server API.

- `0013_paykit_kit_key_last_used.sql` — adds `kit_api_keys.last_used_at` (nullable, touched on every successful `verifyKitAuth` call) — see `docs/SECRET_ROTATION.md` for what it's for.
- `0014_paykit_auth_failures.sql` — `auth_failures`, logging every failed `verifyKitAuth` call (`kit_slug` nullable — an unknown/malformed attempt has none — `reason`, `ip`, `created_at`). Same immutable-from-creation shape as `payment_audit`/`admin_audit`: no RLS policies (service-role only), and only `select`/`insert` ever granted (no `update`/`delete` to revoke later, unlike `0009`/`0011`'s after-the-fact tightening). Backs the admin Overview's Security stat block (`securityStats()` in `src/lib/admin-data.ts`).
- `0015_legal_check_state.sql` — `legal_check_state`, a TTL cache (`email` PK, `checked_at`, `is_current`) for "is this vendor's terms/privacy acceptance current with merqo?" — PayKit owns no acceptance record itself, so `src/lib/legal-gate.ts` calls merqo's `GET /api/merqo/legal-status` and caches the result here for 5 minutes, mirroring merqo's own `vendor_sync_state` throttle. Service-role only (RLS on, zero policies), same shape as `auth_failures`.

- `0016_recover_booking_deposit.sql` — validates and atomically links deposit
  checkouts to their matching bookings, preserving recovery after a failed
  checkout request. The helper is restricted to the service role.
- `0017_link_booking_balance.sql` — validates and atomically links the balance
  checkout, with booking/vendor identity checks and service-only execution.
- `0018_checkout_snapshot.sql` — preserves the payment destination snapshot
  used by a checkout so later configuration changes cannot silently redirect it.
- `0019_private_rate_limiter_and_audit_grants.sql` — revokes inherited public
  execution on the limiter, validates bounded inputs and retains all supported
  windows during cleanup. Removes audit writer privileges beyond SELECT/INSERT.

- `0020_refund_total_integrity.sql` — serializes refund accounting, caps cumulative refunds at the confirmed checkout amount, and preserves refund identity and attribution.
- `0021_kit_api_keys_callback.sql` — adds nullable `kit_api_keys.callback_url`
  and `callback_secret`: where PayKit posts a payment-status callback for that
  kit's transactions, and the secret it presents there. Stored readable, unlike
  `secret_hash`, because PayKit has to send it; the table stays service-role
  only.
- `0022_payment_evidence.sql` — the private storage bucket
  `paykit-payment-proofs` (1 MB, JPEG/PNG/WebP; named apart from QKit's
  `payment-proofs` in the shared project), a read policy scoping objects to
  the vendor's own folder, and `payment_evidence`: one row per transaction
  and kind (`screenshot` today) with the file's path, its sha256 and a
  `detail` JSON. A vendor reads their own rows through the transaction;
  the service role is the only writer and has no delete.
- `0023_transactions_expires_at.sql` — `transactions.expires_at`
  (nullable): when the calling kit gives up on the order. Backfills every
  unpaid `qkit` transaction to 30 minutes after its creation, the window
  QKit already applies, so no stale row can match a later payment. It
  gates automatic matching only; nothing reads it yet.
- `0024_hosted_pay_page.sql` — `pay_token_hash` (a sha256 hex digest, never
  the token), `return_url` and `pay_title` on `transactions`, and
  `return_origin` on `kit_api_keys`. No new grant or policy: a vendor can
  already read their own transactions, nobody but the service role writes
  them. A kit with no `return_origin` cannot use the pay page.
- `0025_booking_inquiries.sql`: `inquiry_forms` (one per vendor: a random
  16-hex `public_id` the vendor cannot write, `business_name`, `enabled`,
  an optional `https://` `terms_url` with `terms_version`) and `inquiries`
  (client name, phone, optional event date, message, `status`
  `new`/`contacted`/`converted`/`declined`, the terms snapshot the client
  accepted, `booking_id` once converted). Vendors read and write their own
  form; on inquiries they may read, delete and change `status` only. No
  client insert: the public form writes with the service role, as does
  conversion's `booking_id`.
- `0026_ops_events.sql`: `ops_events` (`vendor_id`, `kind`, `ref` and `code`
  of at most 64 characters, `created_at`), the failure log behind
  `vendor-activity`'s incidents. `kind` allows only `payment_callback_failed`,
  the one kind PayKit writes. No PII column. RLS on with no policy; the
  service role may select and insert only. `purge_ops_events()` deletes rows
  older than 30 days and is scheduled daily as `paykit-ops-events-purge`
  through pg_cron where it is available (a NOTICE says when it is not).
- `0027_fk_indexes.sql`: indexes every foreign key column the Supabase advisor flagged as unindexed (`admin_audit.admin_id`, `feedback.vendor_id`, `refunds.created_by`).
- `0028_vendor_entitlements.sql`: `vendor_entitlements`, the cache of merqo's per-vendor entitlement (own-row select, no client write grant), the service-role-only `apply_vendor_entitlement()` upsert with its `issued_at` guard, and `vendor_is_entitled()`. Moves the `refunds_insert_own` policy and `enforce_refund_total()` off `vendor_payment_config.plan` onto that helper.
- `0029_drop_vendor_plan.sql`: seeds a paid, open-ended cache row (`issued_at` epoch, so any real push wins) for every vendor that was on `pro`, then drops `vendor_payment_config.plan`.
- `0030_drop_pricing.sql`: drops `pricing`; merqo owns pricing.
- `0033_rate_limits_service_role_select.sql`: grants `select` on `rate_limits` to service role (0001's blanket grant predates the table); fixes the `/admin` overview 42501 on a database built from migrations. No write grant; the security-definer limiter still owns writes.
- `0032_proof_storage_deletions.sql`: `proof_storage_deletions` queue (RLS on, no policies, service role only) plus a row trigger on `payment_evidence` (after delete, or after an update that changes `storage_path`) that queues the old `storage_path` in bucket `paykit-payment-proofs`; cascade deletes from `transactions` fire it too. Each upload attempt writes its own object path, so a replaced screenshot is queued by the update. `/api/cron/proof-storage-drain` removes the objects daily and skips any path a live evidence row still points at.
- `0031_auth_failures_ip_purge.sql`: `purge_auth_failure_ips()` sets `auth_failures.ip` to NULL on rows older than 30 days and returns the count; the rows stay. Security definer (the owner updates, so no UPDATE grant is added), service role may execute. Scheduled daily as `paykit-auth-failures-ip-purge` through pg_cron where available (a NOTICE says when it is not).
- `0036_payout_change_protection.sql`: changing payment details as a vendor needs a sign-in from the last 15 minutes; revokes vendor `DELETE` on `vendor_payment_config`; adds the append-only, masked `payout_change_history`; restrictive `storage.objects` policies stop a payment QR path in use being overwritten or re-uploaded (other objects and deletes are unaffected, in every kit's bucket).
- `0037_remove_customer_details.sql`: `customer_details_removed_at` on `bookings` and `inquiries`, the `booking_removal_check` and `remove_booking_customer_details` functions, and narrower vendor writes on `bookings` (`status` only to `cancelled`, plus the two dates).
- `0038_unbooked_inquiries_purge.sql`: `purge_unbooked_inquiries()` deletes inquiries with no `booking_id` sent more than 12 months ago, whatever their status, and returns the count. An inquiry whose booking link failed, or whose booking was typed in by hand, counts as unbooked. Security definer, service role may execute. Scheduled daily as `paykit-unbooked-inquiries-purge` through pg_cron where available (a NOTICE says when it is not).

## Parent

See the repo root [README.md](../../README.md) for the full layout.
