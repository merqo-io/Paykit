# accept

## Purpose

The legal-acceptance interstitial a signed-in vendor is redirected to when
their accepted terms/privacy versions are behind `@merqo/ui`'s
`LEGAL_VERSIONS`. paykit owns no acceptance record — merqo does — so this
folder's job is entirely to collect the vendor's consent and forward it.

## Contents

- `page.tsx` — `LegalAcceptPage`. Reads the `next` search param (through
  `safeRedirectPath`, `@merqo/ui`) and renders `@merqo/ui`'s `AcceptTermsPage` (a client component, so only
  serialisable props: the server action, the sanitised `next`, the wordmark).
  Deliberately runs no legal-gate check itself — it is what the gate
  redirects to, so gating it would loop. The heading reads "Our terms have changed" and shows no version numbers.
  With `?reason=unavailable` (a failed terms check, set by `requireCurrentLegalAcceptance`) it instead says "We couldn't check the terms right now" with a "Try again" link to `next`; `reason` is Zod-validated and anything else falls back to the terms-changed copy. The vendor stays gated either way.
- The shared form is just the agree checkbox (no typed name); the submit
  button is disabled until it's checked. It posts to `acceptLegalTerms`.
- `actions.ts` — `acceptLegalTerms` server action. Re-checks for a signed-in
  user (redirects to `/login` otherwise), reads the vendor's real
  `ip`/`user_agent`, then `POST`s `/api/merqo/legal-accept` on merqo once
  per doc type (`terms`, `privacy`), each independent so a
  duplicate-acceptance conflict on one never blocks the other. The
  recorded `doc_sha256` hashes `getLegalDocSource(docType, "paykit")` —
  the same kit-scoped content `terms/page.tsx` actually renders, not the
  full multi-kit annex. On success it primes the local `legal_check_state`
  cache (a failed cache write is logged and ignored) and redirects to a `safeRedirectPath`-checked `next` (default
  `/dashboard`).
- The merqo base URL for the `legal-accept` POST comes from `merqoBaseUrl()` in `@merqo/ui/kit-api` (`MERQO_BASE_URL`, default `https://www.merqo.io`).
- `actions.test.ts` — covers the two independent posts, the cache prime,
  `next`-param safety, and the no-user/missing-secret branches, and a
  non-2xx throw.

## Shared package note

`safeRedirectPath` now comes from `@merqo/ui` (v0.31.0) rather than `@merqo/ui`.

## Tab title

`page.tsx` exports `metadata.title = "Accept the updated terms"`, which the root layout's `%s | paykit` template turns into "Accept the updated terms | paykit". `src/app/page-titles.test.ts` checks it.

## Parent

[legal](../README.md)

The `next` form field is length-checked by Zod before `safeRedirectPath` runs.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

The "We couldn't check the terms right now" state renders inside the shared `AuthShell` (wordmark, title and line), with a shared `Button` for "Try again".
