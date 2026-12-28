# tests

## Purpose

The pgTAP suite that proves PayKit's Postgres-enforced authorization
actually holds. Because authorization lives in RLS policies and grants
rather than in application code (see `AGENTS.md`), this suite — not the
Vitest suite — is the authoritative check on it: a mocked unit test can only
assert what the app _asks_ the database for, never what the database
_permits_.

## Contents

- `rls.test.sql` — one rolled-back transaction with inline fixed-UUID
  fixtures (Vendor A: no entitlement, UEN PayNow config; Vendor B: paid
  entitlement, mobile PayNow config). Asserts, per role:
  - **RLS is enabled** on every protected table (`vendor_payment_config`,
    `transactions`, `refunds`, `kit_api_keys`, `feedback`, `vendor_prefs`,
    `bookings`).
  - **`admin_audit` is append-only** (migration `0009`) — `service_role`
    can still `SELECT`/`INSERT` (the app's only write path, via
    `recordAudit()`) but a direct `UPDATE`/`DELETE` raises `42501`, checked
    independently of RLS (which never binds `service_role`).
  - **Cross-vendor isolation** — A reads/writes only its own
    `vendor_payment_config`/`transactions`; B's rows (including refunds)
    are invisible.
  - **Pro-gated refunds** — B (pro) can insert a refund against its own
    `confirmed` transaction; A (free) cannot, and neither vendor can read
    or write the other's.
  - **`anon` is locked out** of everything except the cross-kit checkout
    API's own service-role path — no direct table access.
  - **`payment_audit` is append-only** (migrations `0011` and `0019`),
    same treatment as `admin_audit`; A/B each read only their own
    transaction's rows.
  - **`check_rate_limit` is service-role-only** (migration `0019`, correcting the inherited PUBLIC privilege from `0012`) —
    `EXECUTE` is granted to `service_role`, not `authenticated`/`anon`.
  - **Booking ownership** — A reads/inserts/cancels only its own
    `bookings` row (an update targeting B's booking id affects 0 rows);
    inserting one for B's `vendor_id` throws. `deposit_transaction_id`/
    `balance_transaction_id` are excluded from the vendor's own `UPDATE`
    grant (`0010_paykit_bookings.sql`) — A repointing its own booking's
    `deposit_transaction_id` at B's transaction gets a `permission denied`
    error, not a silent no-op, since that FK is what
    `sync_booking_status()` trusts.
  - **`legal_check_state` is service-role-only** (migration `0015`) — RLS
    enabled, zero policies; both `authenticated` (vendor A) and `anon`
    are denied direct `SELECT`, matching `kit_api_keys`'s treatment.

  Keep `select plan(N)` in step with the number of assertions; pgTAP fails
  the run on a count mismatch.

- `vendor-prefs-onboarding.test.sql` — the `0034` `vendor_prefs` onboarding columns exist, and a vendor can update their own row (including upsert with no row yet) but not another vendor's.
- `db-hygiene.test.sql`, the `0027` foreign key indexes, RLS on every table, admin-only `admins` reads, own-row-only `vendor_entitlements` reads and no client access to `auth_failures`.

## Connectivity

Run with `supabase test db` (Supabase CLI, Docker required), which applies
`../migrations/` to a fresh local database first — so a malformed migration
fails here too. CI runs it as the `db` job in `.github/workflows/ci.yml`.
The fixtures are inline and self-contained — no seed file, no API keys, no
running Next.js app needed.

## Parent

See the repo root [README.md](../../README.md) for the full layout.

`refund-integrity.test.sql` covers cumulative refund caps, atomic multirow rejection, vendor authorization, integer overflow, and service corrections. `isolation/refund-concurrency.spec` is a PostgreSQL isolationtester specification for concurrent READ COMMITTED and REPEATABLE READ inserts; it is not run by `supabase test db` and has not yet been executed. The parent checkout write deliberately forces a serialization failure for conflicting repeatable-read snapshots. See [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html) and [trigger visibility](https://www.postgresql.org/docs/current/trigger-datachanges.html).

Focused pgTAP suites: `deposit-recovery.test.sql` validates atomic deposit linking, `balance-link.test.sql` validates balance ownership and payment identity, `checkout-snapshot.test.sql` protects stored payment destinations, and `private-rate-limiter.test.sql` checks service-only bounded counters, service-role-only read access to `rate_limits` and append-only audit privileges. Prepared security migrations and SQL fixtures require local database execution before claiming runtime validation.

`payment-evidence.test.sql` covers migration `0022`: a vendor reads only their own `payment_evidence` rows and only their own objects in `paykit-payment-proofs`, cannot find another vendor's row by its hash, and cannot write, edit or delete evidence; anon has no access; the service role inserts and replaces but cannot delete; and the bucket is private with its size and type limits.

`vendor-entitlements.test.sql` covers migrations `0028` to `0029`: RLS and grants on `vendor_entitlements`, execute grants on `apply_vendor_entitlement`, the `issued_at` stale guard, an unknown email, and `vendor_is_entitled` for paid, expired, open-ended, running-pass and ended-pass rows.

`ops-events.test.sql` covers migration `0026`: RLS on with no policy; an unknown kind and a 65-character `ref` or `code` are rejected; the purge deletes a 31-day-old row and keeps a 29-day-old one; the service role selects and inserts but cannot delete; `authenticated` and `anon` can neither select nor insert, and `authenticated` cannot run the purge.

`booking-inquiries.test.sql` covers migration `0025`: RLS on `inquiry_forms` and `inquiries`; a form gets a random 16-hex public id the vendor cannot choose; a terms snapshot needs url, version and time together; a vendor reads only their own inquiries and form, cannot insert an inquiry or set `booking_id`, can change status, cannot delete or create another vendor's rows; anon has no access.

`proof-storage-deletions.test.sql` covers migration `0032`: the queue has RLS and no policies; the trigger function is security definer with an empty `search_path`; an update that keeps the storage path queues nothing and one that changes it queues the old path; a direct `payment_evidence` delete and a cascade from deleting the transaction each queue the object path; `anon` and `authenticated` cannot read or write the queue; `service_role` can.

`retention-purges.test.sql` covers migrations `0031` and `0038`. For `0038`: `purge_unbooked_inquiries` is security definer with an empty `search_path`; unbooked `new`, `contacted`, `declined` and `converted` inquiries older than 12 months are deleted and counted; a younger one and old ones linked to a booking (`converted` or `contacted`) stay, with the booking; a second run returns 0; only `service_role` can run it. For `0031`: `purge_auth_failure_ips` is security definer with an empty `search_path`; a 31-day-old row loses its ip but keeps `kit_slug`, `reason` and `created_at`; a 29-day-old row keeps its ip; already-null rows are not counted; `anon` and `authenticated` cannot run it; `service_role` can and still has no UPDATE privilege.

`transactions-free-window.test.sql` covers migration `0035`: a Free vendor cannot read its own 31-day-old row, reads a 1-day-old row and an old claimed row; an entitled vendor reads old and new rows; a lapsed paid vendor and an expired event pass vendor cannot, an active event pass vendor can; neither sees the other's rows; the report queries (confirmed, date-bounded) obey the same window.

`payout-change-protection.test.sql` covers migration `0036`: the first set-up and a no-op save pass with an old sign-in; a change needs a fresh `amr` entry (missing, malformed, token-refresh and future ones are refused); a vendor cannot delete their config; history is masked, own-row only and unwritable; the service role is not gated but is recorded; a QR image in use cannot be overwritten, moved over or re-uploaded; deleting the auth user still works.

`remove-customer-details.test.sql` covers migration `0037`: the owner removes details from a cancelled and a fully paid booking, including the screenshot of a payment never linked to the booking; active, claimed, another vendor's and anonymous calls are refused; amounts, transactions and refunds stay; a second call changes nothing; a vendor session cannot raise or revive a status, change amounts or names or set the removal time, but can still cancel and move dates; the payment sync still works; a new inquiry without a phone is refused.
