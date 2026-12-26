# payments

## Purpose

The two payment-method kinds vendors can configure, and how a checkout view
is derived from whichever kind is set. Neither file does I/O — both are pure
builders, kept that way since PayKit never holds your money and there's nothing
to await here.

## Contents

- `paynow.ts` — `crc16` (CRC-16/CCITT-FALSE over UTF-8 bytes, matching what
  a QR scanner computes) and `buildPayNowPayload`: the EMVCo Merchant-
  Presented QR payload builder for PayNow. Ported verbatim from QKit's own
  `docs/superpowers/specs/2026-06-28-qkit-payments-seam-design.md` — do not
  reintroduce a QKit-local copy; QKit now calls PayKit for checkout.
- `paynow.ts` also holds `sanitizePayeeName` (tag 59 keeps only `A-Za-z0-9`
  and single spaces, cut to 25 characters, `MERCHANT` when nothing is left) and
  `payNowExpiryDate` (the `YYYYMMDD` SGT date of the later of now + 24h and the
  checkout expiry, written as sub-tag 26/04). Both exist because Google Pay SG
  rejects the unsanitised, expiry-less payload. `buildPayNowPayload`'s
  `rawName: true` and omitted `expiry` reproduce the older format so
  `checkoutKind` can still verify payloads stored before this change.
- `paynow-refresh.ts` — `refreshPayNowExpiry`: a stored PayNow payload with
  26/04 moved to a current date and the CRC recomputed, every other field byte
  for byte; anything `checkoutKind` cannot verify is returned as it is. Used
  for booking payments only (`../booking-qr.ts`). A payload from before 26/04
  keeps its unsanitised name, so with punctuation in it the shown copy no
  longer verifies with `checkoutKind`.
- `tlv.ts` — `fields`, the strict EMV TLV parser shared with `checkoutKind`.
- `adapter.ts` — `renderCheckout(config, ctx)`: given a
  `VendorPaymentConfig`, returns a `CheckoutView` discriminated on how the
  customer should pay — `{type:"qr"}` (built PayNow payload) for `kind:
"paynow"`, `{type:"link"}`/`{type:"image"}` for `kind: "pointer"`
  (whichever of `url`/`qr_image_url` is set). For `paynow`, `ctx.paymentReference`
  (when given) is the bill number, else `ctx.orderRef`; `pointer` ignores it. `autoVerify()` is a reserved-
  but-dark stub — throws unconditionally; do not wire it to a real
  provider (see root `AGENTS.md`).
- `provider.ts` — `PaymentProvider` interface, the `direct` provider
  (wraps `renderCheckout`), and `getProvider()` (reads `PAYKIT_PROVIDER`,
  defaults/falls back to `direct`). The seam a future real gateway
  provider plugs into — see the root `AGENTS.md` and
  `docs/superpowers/specs/2026-08-13-paynow-tap-to-pay-design.md` (QKit
  repo) for why.

## Connectivity

`renderCheckout` is called through `provider.ts`'s `directProvider` — the
checkout route calls `getProvider().createCheckout(...)`, not
`renderCheckout` directly, so a future non-default provider needs no route
change. `buildPayNowPayload`/`crc16` are only reached through
`renderCheckout` for `kind: "paynow"`, but are exported directly for their
own unit tests.

Test fixtures build a `VendorPaymentConfig` without a `plan`: the plan moved to
the merqo entitlement cache (`paykit.vendor_entitlements`) and is not part of
the config row any more.

## Parent

[lib](../README.md)

`provider.ts` keeps `ProviderCheckoutStatus` module-private; only `PaymentProvider` and its input types are exported.
