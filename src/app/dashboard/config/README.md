# config

## Purpose

Payment method setup — a vendor picks between a generated PayNow QR or their
own BYO payment link/QR image, and saves it as their `vendor_payment_config`.

## Contents

- `page.tsx` — server component: loads the vendor's current config, renders
  a `PageHeader` (title and description, no eyebrow) and `PaymentConfigForm`, or, when the read fails, an error with a retry link and no form (a blank form could overwrite saved details). Content sits in `PageContainer width="form"` (not
  `<main>` — the parent `dashboard/layout.tsx` owns that landmark and the
  page-family's canonical `max-w-7xl` outer width); a form this size reads
  better narrower than the full dashboard width.
- `pointer-presets.ts` — pure data module for the BYO preset picker: the
  `POINTER_PRESETS` catalogue (Stripe Payment Link, HitPay Payment Link,
  PayLah! QR, Other/Custom), `POINTER_PRESET_ORDER`, and
  `derivePointerPreset()` — a best-effort re-derivation of which preset an
  existing saved `pointer` config likely came from, used to pre-select the
  picker on edit. UI-only: no preset ID is persisted, see
  `docs/superpowers/specs/2026-08-14-paykit-byo-preset-directory-design.md`.
- `payment-config-form.tsx` — client form (PayNow, link, QR and save-status sections are small components in the same file; state stays in the form): radio-toggles (grouped in fieldsets with legends; accessible names are the visible text; the save confirmation is a `role="status"` line with an icon) between PayNow/BYO
  `kind`; for BYO, a `pointer-presets.ts` card picker drives which mode
  (link vs QR) is locked, what pre-fills the label, and which "where to
  find this" instructions/URL-shape warning render, before falling through
  to the same link input or `@merqo/ui` `ImageUploader` (wired through
  `uploadPaykitImage`/`resizeToWebp` from `src/lib/`, `imageComponent={Image}`,
  `variant="thumb"`) as before; live-previews the generated PayNow QR for
  the `paynow` branch.
- `payment-config-form.tsx` also calls `markQrPreviewed` (`../onboarding-actions.ts`) once when the live QR preview first renders, stamping `vendor_prefs.qr_previewed_at` one time for the Home setup checklist.
- `payment-config-form.dom.test.tsx` — RTL/jsdom coverage of both `kind`
  branches, the preset picker, and the save flow.
- `pointer-presets.test.ts` — unit coverage for every preset's `urlPattern`
  (where present) and `derivePointerPreset()`'s Stripe/HitPay/fallback
  branches.
- `page.dom.test.tsx` — awaits `ConfigPage()` directly and renders the
  result (same pattern as `dashboard/layout.dom.test.tsx`), with
  `PaymentConfigForm` stubbed so the test stays focused on `page.tsx`'s own
  job: fetching the vendor + config and passing them through as props.
- `actions.ts` — `getConfig` returns `{ ok: true, config }` (`config` null when nothing is saved) or `{ ok: false }` on a failed read. `saveConfigAction`: validates + persists the form via the
  vendor-scoped RLS client. Persists with an explicit select-then-
  insert-or-update, not `.upsert()`: PostgREST's `ON CONFLICT DO UPDATE`
  path requires table-level `UPDATE` privilege regardless of column-level
  grants, but `vendor_payment_config`'s `UPDATE` grant is deliberately
  column-scoped (`0001`), so `.upsert()` failed permission checks on every
  save. The plan no longer lives on this table; it comes from the
  entitlement cache.
- `actions.test.ts` — unit coverage for both config kinds, validation
  failures, and the insert-vs-update branch.

## Changing saved details

Changing existing payment details needs a sign-in from the last 15 minutes. The
database enforces it (migration `0036`); `page.tsx` and `saveConfigAction`
check the same rule with `hasRecentSignIn` (`src/lib/recent-sign-in.ts`) only
to tell the vendor. `sign-in-again.tsx` links to `/login?next=` this page and
never signs out, because the session is shared across Merqo apps. A refused
save keeps the typed values. After a saved change (not the first set-up or a
no-op) the vendor gets a masked alert through `sendVendorAlert`, sent with
`after()`. `payout-history.tsx` shows when the details last changed and the
last five changes, or says the history could not load.

## Deferred QR upload

`payment-config-form.tsx` passes `deferUpload` to its QR `ImageUploader`, so
a picked image is previewed from a local `blob:` URL and nothing is uploaded.
Its `useActionState` action commits a pending QR with `commitPendingImages`
before calling `saveConfigAction`, swapping the preview URL in the form data
for the public URL. An upload failure stops the save; an upload or save
failure deletes what uploaded (`removeUnsavedImages`). Covered by
`payment-config-form.qr.dom.test.tsx`, which also pins the bucket:
`vendor-images`, the one PayKit's own pages use. A payment QR is never
uploaded to a calling kit's bucket from here.

## Way back to the calling app

Another merqo app can link here as `/dashboard/config?return_to=<address>`
(QKit's booth form does). `page.tsx` passes the value through
`familyReturnUrl` (`src/lib/return-to.ts`) and hands the form either the
checked address or null. After a successful save the form shows "Back to
your booth" as a primary button to it, beside the saved message. Nothing is
shown before a save, after a failed one, or for an address outside the merqo
family, and the page never redirects by itself. A vendor who is not signed in
is sent to `/login?next=<this page with its checked return_to>`
(`pathWithReturnTo` and `loginRedirectPath` in `src/lib/return-to.ts`, called
through `getVendorSession`); an invalid `return_to` is dropped before that
redirect. The login page accepts `next` only as a same-origin relative path
and uses it for password sign-in and for the Google and email-link callbacks
(`/auth/callback?next=`), so the vendor lands back here with `return_to`.

## Replaced QR-image cleanup

`saveConfigAction` reads the previous `qr_image_url` alongside its existence
check and, only after the write succeeds, deletes the image the save replaced
or cleared (switching to PayNow clears it) with `removeReplacedQrImage` from
`src/lib/qr-image-cleanup.ts`. It deletes with the vendor-session client, so
the bucket's owner-folder DELETE policy applies too. A failed save deletes
nothing.

## Shared package note

The BYO payment-QR upload's resize step now calls `@merqo/ui`'s `resizeToWebp` (v0.31.0). `payment-config-form.tsx` still renders its live preview QR with `react-qr-code`, not `qrSvg` — the preview payload is derived from form state, and `qrSvg` is async and server-only.

## Tab title

`page.tsx` exports `metadata.title = "Payment setup"`, which the root layout's `%s | paykit` template turns into "Payment setup | PayKit". `src/app/page-titles.test.ts` checks it.

## Parent

[dashboard](../README.md)

`radio-option-card.tsx` shares the two pickers' label/control shell while retaining separate kind/preset state and compact preset spacing.

The config read lists its columns (`CONFIG_COLUMNS`).

The save action's fallback validation error reads "Check the highlighted fields and try again".

Page chrome here (PageHeader) comes from `@merqo/ui`; PayKit keeps no local copy.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

`pointer-presets.ts` keeps `PointerPresetMode` module-private; only the preset shape and lookups are exported.

Inline save errors on the payment form use the shared `FormError`. The Stripe and HitPay link warnings in `pointer-presets.ts` contain no em dash.

The amber warning on a pointer URL uses the `warning` tone (`--warning` in `globals.css`), not a palette colour.

The sample QR preview sits in a shared `ElevatedCard`.

The payment setup form submits through `submitKeepingValues` (`@/components/submit-keeping-values`), so a failed save leaves the chosen options and typed values in place. It keeps its `action` because it is server-rendered: a Save before hydration must not become a plain GET.
