# [booking_id]

## Purpose

`GET /api/v1/bookings/{booking_id}` — a calling kit reads one booking's live
deposit/balance status (e.g. QKit showing PayKit's booking status inline on
its own booth dashboard). Bearer-secret authenticated (`verifyKitAuth`),
service-role. Read-only — never touches funds, never verifies a payment,
just reports the same status `sync_booking_status()` already keeps correct.
Only the QKit key may read it (`QKIT_READER_KITS`): `paykit.bookings` has no
kit column, so any other kit's valid key gets 403 and the denied kit_slug and
booking_id are logged. The id is validated as a UUID (400) before the kit
check, so the log line never holds an unvalidated value. QKit is trusted server-to-server via its bearer
secret, not asked to prove which vendor owns the booking.

## Contents

- `route.ts` — `GET`: reads `paykit.bookings` by id, then looks up its
  linked `deposit_transaction_id`/`balance_transaction_id` (when set) to
  report whether each is `confirmed`. Returns `{ booking_id, status,
event_date, deposit_amount_cents, balance_amount_cents,
total_amount_cents, deposit_confirmed, balance_confirmed }`; 403 for a non-qkit kit, 404 when the
  booking doesn't exist, 503 on a DB read failure.
- `route.test.ts` — covers auth/forbidden/validation/not-found/upstream-failure paths
  and both confirmed-flag combinations (present-and-confirmed,
  present-and-not-confirmed, not-yet-created).

## Parent

[bookings](../../README.md)
