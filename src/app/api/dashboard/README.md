# api/dashboard

Session-authenticated (cookie and RLS, no bearer secret) endpoints the vendor
dashboard polls. They sit outside `/dashboard` so a signed-out request gets a
401 instead of the proxy's redirect to `/login`.

- `waiting/route.ts` — `GET` returns `{ count, cents, readAt }` for the
  signed-in vendor's payments waiting to be confirmed (`no-store`; `readAt` is
  taken before the read). 401 signed out, 503 when the read fails. It takes no
  input.
