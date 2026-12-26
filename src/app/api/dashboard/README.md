# api/dashboard

Session-authenticated (cookie and RLS, no bearer secret) endpoints the vendor
dashboard polls. They sit outside `/dashboard` so a signed-out request gets a
401 instead of the proxy's redirect to `/login`.

- [`waiting/`](waiting/README.md): payments waiting to be confirmed.
