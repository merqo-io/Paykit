# PayKit design

This file records PayKit's own design values. Shared rules are linked, not restated.

## Public pages

Public pages (landing, about, FAQ, legal) follow the shared rules at https://github.com/merqo-io/merqo-ui/blob/main/docs/public-page-rules.md, and this section never restates them, it only adds PayKit's own values.

- Radius: `--radius` is `0.625rem` (`src/app/globals.css`).
- Product object: the landing hero shows `CheckoutCard` (`src/components/landing/checkout-card.tsx`), a decorative PayNow checkout stand-in with a placeholder QR pattern, a "preview" badge and a "Sample" label. It is bordered with `border bg-card`, no shadow.
- Status: the landing says "In build" with "Built, not yet tried with vendors." (`src/components/landing/hero.tsx`). Other public pages match that wording until PayKit is tried with vendors.
- Money copy: PayKit never touches the money. It shows a PayNow QR or the vendor's own payment link or QR, and tracks status. Public copy claims no more than that.
