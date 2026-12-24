# login

## Purpose

The single sign-in/sign-up page (`/login`): email+password and Google
OAuth, plus a request for a password-reset link. No separate `/signup`
route; mode is a client-side toggle on this one page. Choosing the new
password happens on `/reset-password`.

## Contents

- `page.tsx`: `LoginPage()` wraps `LoginScreen` in `<Suspense>` (it reads
  `useSearchParams()` for `?error=oauth`, `?error=link` and `?mode=signup`). The screen is
  the shared `AuthShell` and `LoginForm` from `@merqo/ui`; this file supplies
  the Supabase callbacks:
  - Google OAuth via `supabase.auth.signInWithOAuth`, redirecting through
    `/auth/callback`; `queryParams: { hl: "en" }` forces an English consent
    screen regardless of the visitor's browser/account locale. The button
    stays disabled after success (`navigatingAway()`) while the browser leaves.
  - Email+password sign-in/sign-up via `supabase.auth.signInWithPassword`/
    `signUp`. A sign-up that returns no session (email confirmation on)
    swaps the form for a local "Check your email" card instead of silently
    redirecting to a dashboard the unconfirmed user can't reach yet; "Back to
    sign in" returns to the form in sign-in mode. The shared form's inline
    `{ notice }` cannot express that card, so it stays local.
  - "Forgot password?" (sign-in mode only) calls
    `supabase.auth.resetPasswordForEmail`. The shared form asks for the
    email first, a failed call shows a plain sentence, and success toasts.
    Every callback maps Supabase errors through the shared
    `authErrorMessage` (which covers `signup_disabled`) and returns the final copy; a thrown failure shows
    "Could not connect. Try again.". `mapError` is the identity because the
    form only passes it a string, which would lose the HTTP status the
    rate-limit rule matches. The reset link lands on `/auth/callback`, which
    establishes a recovery session and forwards to `/reset-password`.
  - In sign-up mode a "Password requirements" row with a tap-to-open
    `InfoTooltip` (`PASSWORD_REQUIREMENTS_HINT`) sits above the form; the
    shared `LoginForm` has no slot beside its own Password label.
  - `Wordmark` (`@/components/landing/wordmark`) and the tagline fill
    `AuthShell`'s wordmark slot; the heading and subtitle follow the mode via
    `onModeChange`.
  - Gaps against the shared components are in
    [`docs/merqo-ui-login-gaps.md`](../../../docs/merqo-ui-login-gaps.md).
- Error copy and the password hint come from `@merqo/ui` (`authErrorMessage`, `weakPasswordMessage`, `PASSWORD_REQUIREMENTS_HINT`); the kit keeps no copy of them.
- `page.test.tsx`: RTL/jsdom tests: the `?error=oauth` and `?error=link` banners, the
  check-your-email state on a sessionless sign-up (and returning from it via
  "Back to sign in"), the redirect-on-session-present path, password sign-in
  and Google sign-in by touch, the mode toggle, and the Forgot password flow
  (visible only in sign-in mode, sends a reset email and toasts, asks for an
  email when empty, shows plain copy on a failed reset call).
- `login-page.dom.test.tsx`: RTL/jsdom test asserting the page renders a
  single top-level heading alongside the Google and email/password form.

## Connectivity

Signed-out visitors land here from `landing/nav.tsx`'s "Log in"/"Get
started" links. On success it calls `router.push(next)` +
`router.refresh()`, where `next` is the `?next=` query value if it is a
same-origin relative path (`safeNextPath` in `src/lib/return-to.ts`, shared
with `/auth/callback`: it rejects whitespace, control characters, backslashes
and encoded `//`, and returns only path, query and hash) and `/dashboard`
otherwise (login checks `next` only as a same-origin path; a nested
`return_to` inside it is re-validated by `familyReturnUrl` on
`/dashboard/config`); the Google and email-link callbacks carry the same `next` to
`/auth/callback`; `/dashboard`'s `layout.tsx` (`getVendorSession()`) is
the actual auth gate this page's happy path leads into.

Supabase setup: Auth, Redirect URLs must allow
`https://paykit.merqo.io/auth/callback**`,
`https://paykit-staging.merqo.io/auth/callback**` and
`http://localhost:3000/auth/callback**`. Because `emailRedirectTo` and the
Google `redirectTo` now carry `?next=`, a missing wildcard makes Supabase fall
back to the Site URL and the vendor loses the return trip to the booth (password
sign-in still works). See `docs/DEPLOY.md`.

Google branding uses `GoogleMark` from `@merqo/ui`; no local copy remains.

## Tab title

`layout.tsx` exports `metadata.title = "Sign in"`, which the root layout's `%s | paykit` template turns into "Sign in | PayKit". `layout.tsx` exists only to set it, because `page.tsx` is a client component and cannot export `metadata`. `src/app/page-titles.test.ts` checks it.

## Parent

[PayKit](../../../README.md)

`layout.tsx` also forces per-request rendering so the nonce CSP from `proxy.ts` reaches this page's scripts.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

During a festival run both cards (the form and "Check your email") take
`FestiveLoginDecoration` as `decoration`, a corner `FestiveMotif` as
`signature` and a second motif beside the wordmark. None is given `now`, so the
server HTML is plain and the browser clock decides after hydration.
