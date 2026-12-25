# api/dashboard/waiting

`route.ts` — `GET` returns `{ count, cents, readAt }` for the signed-in
vendor's payments waiting to be confirmed (`no-store`; `readAt` is taken before
the read). 401 only for a missing or invalid session; 503 when the read fails or
the auth server cannot answer. It takes no input. The
parent [README](../README.md) says why it sits outside `/dashboard`.
