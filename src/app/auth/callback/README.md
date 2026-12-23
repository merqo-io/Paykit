# callback

## Purpose

Supabase auth callback: exchanges the OAuth code for a session, then redirects.

## Contents

- `route.ts`: `GET`. Parses the `code` and `next` query values with `authCallbackQuerySchema` and `redirectPathSchema`. A missing, oversized or failing code goes to `/login?error=oauth`; `next` goes through `safeNextPath` (`src/lib/return-to.ts`) and is followed only when it is a same-origin relative path with no whitespace, control characters, backslashes or encoded `//`, otherwise `/dashboard`. Both failures are logged with `console.error` (provider `error`, `error_code` and `error_description`, or the exchange error), stripped of control characters and capped at 200 characters; the `code` is never logged.
- `route.test.ts`: missing and oversized codes, a successful exchange, safe and unsafe `next` values, an exchange error, and what each failure logs.

## Parent

[auth](../../README.md)
