# File layout

Moved from AGENTS.md. Where things live in PayKit.

```
src/app/                          — app router (dashboard, login, API routes)
src/app/api/v1/checkout/          — POST /api/v1/checkout, GET/POST /api/v1/checkout/{id}[/claim|/confirm|/vendor-decision]
src/app/api/v1/vendors/           — GET /api/v1/vendors/{vendor_id}/config (QKit only)
src/app/api/v1/bookings/          — GET /api/v1/bookings/{booking_id}
src/app/dashboard/                — vendor dashboard (config, transactions, stats)
src/components/nav/               — phone BottomTabBar, MoreSheet and desktop SideRail (no PayKit imports)
src/components/page-shell.tsx     — PageShell: title/description/action frame and page widths (action anchored above the tab bar below lg)
src/components/onboarding-checklist.tsx — "Get set up" card on Home (progress, step links, dismiss, set-up state)
src/app/dashboard/onboarding-actions.ts — best-effort writes: dismissOnboarding, reopenOnboarding, markQrPreviewed
src/app/api/dashboard/waiting/    — GET the signed-in vendor's payments waiting to be confirmed, polled by the dashboard
src/lib/onboarding.ts             — pure deriveOnboarding(): step state and card visibility
src/components/list/              — shared list-page pieces: ListError, UrlPager (link pager), PhoneRow/PhoneList (phone list rows), FILTER_SELECT_CLASS
src/proxy.ts                      — Supabase session refresh + /dashboard guard (Next 16)
src/lib/supabase/                 — browser / server / service clients + mw helper (schema=paykit)
src/lib/payments/paynow.ts        — EMVCo PayNow QR builder (ported verbatim from QKit)
src/lib/payments/adapter.ts       — renderCheckout (paynow|pointer) + reserved-but-dark auto-verify stub
src/lib/payments/provider.ts      — PaymentProvider seam: direct provider (wraps renderCheckout, unchanged) + getProvider() (PAYKIT_PROVIDER-selected, defaults/falls back to direct)
src/lib/nav.ts                   — dashboard nav config (key, label, icon, href, tier, placement, showWhen) for the tab bar, rail and More sheet
src/lib/tx-state.ts               — pure pending→claimed→confirmed transition logic
src/lib/checkout.ts               — createCheckout(): shared by POST /api/v1/checkout and dashboard/bookings/actions.ts
src/lib/booking-status.ts         — pure balanceDueBadge(): dashboard-badge-only "balance due soon" reminder
src/lib/kit-auth.ts               — bearer-secret verification for calling kits
src/lib/qkit-readers.ts           — the kit slugs allowed to read vendor config and booking status
src/lib/schemas.ts                — Zod: vendor payment config write schema (paynow|pointer)
src/lib/api-schemas.ts            — Zod: HTTP API request/response contracts + shared uuidSchema path-param validator
src/lib/vendor-session.ts        , shared dashboard auth guard (getVendorSession)
src/lib/vendor-entitlement.ts    , entitlement cache readers: resolvePlan, readVendorPlan, readAllVendorPlans
src/lib/merqo-entitlement-contract.ts, Zod schema of merqo's entitlement push (copied from merqo)
src/app/api/merqo/entitlement/   , POST receiver for merqo's entitlement push
src/lib/proof-storage-cleanup.ts  — drains the queue of deleted payment screenshots from Storage
src/app/api/cron/proof-storage-drain/ — daily Vercel Cron route that runs the drain
src/lib/recent-sign-in.ts         — 15-minute recent sign-in check on the verified amr claim (UX; the database enforces it)
src/lib/payout-history.ts         — payment detail change history reads and wording
src/lib/vendor-alert.ts           — sendVendorAlert(): plain text through merqo's vendor Telegram bot
src/lib/vendor-telegram.ts        — status, connect link and disconnect for the shared vendor Telegram connection
src/lib/types.ts                  — type-only barrel over db-types/ (importers use @/lib/types)
src/lib/db-types/database.ts      — Database interface (tables, RPCs; mirror of supabase/migrations)
src/lib/db-types/json.ts          — Json type
src/lib/db-types/vendor.ts        — vendor plan, payment config, prefs, entitlement and legal-check types
src/lib/db-types/payments.ts      — transaction, refund, feedback, payment audit and evidence types
src/lib/db-types/bookings.ts      — booking and inquiry types
src/lib/db-types/admin.ts         — admin, admin audit, auth failure, ops event and proof storage deletion types
scripts/create-kit-key.mjs        — mint + store a hashed bearer secret for a calling kit
supabase/migrations/              — SQL schema + RLS + grants
supabase/tests/rls.test.sql       — pgTAP RLS suite
test/contract/                    — HTTP API contract test (mirrors merqo's qkit-metrics precedent)
```
