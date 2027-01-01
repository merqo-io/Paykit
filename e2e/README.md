# e2e

## Purpose

Playwright end-to-end smoke tests. They need only `pnpm dev` and
`playwright install`, with dummy Supabase values and no live database.

## Contents

- `smoke.spec.ts` — public smoke: the landing page renders its "Get paid by PayNow"
  hero heading, and `/login` renders its "Continue with Google"
  button.
- `auth-guard.spec.ts` — signed-out route protection: `/dashboard` and
  `/dashboard/transactions` and a deep link with a query redirect to
  `/login?next=<that path>`. `src/proxy.ts` resolves
  `user: null` locally when there is no session cookie, so the redirect fires
  without a database.
- `pay-page.spec.ts` — the hosted pay page's refusals: no token, an empty,
  short, padded or repeated token and an id that is not a uuid are all a 404
  showing no payment, a well-formed link with no database behind it shows
  only the "Could not load payment" retry notice, and the page sends `Referrer-Policy: no-referrer`
  and `X-Robots-Tag: noindex, nofollow`.

## Connectivity

Run by `pnpm test:e2e` (`playwright.config.ts`, which starts `pnpm dev`) and
by the `e2e (public smoke)` job in `.github/workflows/ci.yml`. Vitest does
not pick these files up: its `include` covers `test/` and `src/` only.

## Parent

[PayKit](../README.md)

- `csp.spec.ts`: in CI (production build) `/login` serves a nonce CSP with nonced scripts and no violations, and `/` keeps the static policy.
- `signed-in-smoke.spec.ts`: signed in as an admin vendor with MFA cleared (`aal2`), `renderSmoke` over every dashboard and admin page (Reports and its Earnings tab included), failing on a 5xx, error boundary (matched by the `error.tsx` titles), page error, CSP violation, 404 or redirect. It seeds a current legal acceptance and a vendor profile, without which the dashboard routes redirect or crash before rendering; a password-only (`aal1`) admin session is sent to `/mfa`. It starts the stand-in below itself and runs in its own Playwright project after the others, because `pay-page.spec.ts` expects no database on that port. Apart from those it sees empty data, not seeded rows. It also checks that page headings keep a gap below them, measuring only once the streamed page has dropped its hidden copy.
  It also measures, at 390px and 1280px, that the plan, profile, booking, inquiry and admin pages leave at least 24px under the page header, adding one booking and one inquiry row so the two detail pages render.
- `mock-supabase.ts`: not a spec; a small `http` server standing in for GoTrue and PostgREST, plus `signedInCookie()`, which builds the Supabase auth cookie for a signed-in session.
