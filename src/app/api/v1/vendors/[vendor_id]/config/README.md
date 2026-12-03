# config

## Purpose

`GET /api/v1/vendors/{vendor_id}/config` — QKit reads a vendor's full payment
config so it can pre-fill its own edit form on re-open. Bearer-secret
authenticated (`verifyKitAuth`), service-role. There is no write handler: a
vendor sets payout details only in PayKit's own dashboard
(`/dashboard/config`), so a leaked kit key cannot redirect payments.

## Contents

- `route.ts` — `GET`: returns the full `vendor_payment_config` row —
  `{ has_config, display_name, kind, payee_name, uen, mobile, label, url,
qr_image_url }` — with every field `null`/`false` when no config exists
  yet. Only kits in `CONFIG_READER_KITS` (`qkit`) may read; another kit's
  valid key gets 403 and the denied kit and vendor are logged. No/invalid key
  is 401; a malformed vendor id is 400 and is checked before the kit, so the
  log line only ever holds a valid UUID.
- `route.test.ts` — covers the missing write handlers (405), the 401/403/400/503
  paths and the full GET response shape for paynow, pointer, and unconfigured
  vendors.

## Parent

[vendors](../../README.md)
