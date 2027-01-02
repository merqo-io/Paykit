# docs

- `DEPLOY.md` — Supabase/Vercel deployment runbook, including the Staging section: PayKit's `Preview` values on the shared staging Supabase project, QKit's staging caller key, and the staging-first gate for PRs that add a migration. Also lists the Supabase Auth Redirect URLs that must allow `/auth/callback**` on production, staging and localhost so the `return_to` round trip survives Google and email-link sign-in. Also covers which branches deploy: only `main` and `staging` from git, previews via the `vercel` CLI.
- `SECRET_ROTATION.md` — how to safely rotate a calling kit's bearer
  secret (today's real hard-cutover constraint, using `last_used_at` to
  confirm timing), and how to rotate the separate callback secret.
- `merqo-ui-login-gaps.md`: where the shared `AuthShell` and `LoginForm` from `@merqo/ui` (v0.70.0) fall short of PayKit's old login page, with the smallest change to close each gap; written for the other five kits before they adopt the shared form.
- `FILE-LAYOUT.md` (lists the entitlement receiver, the QKit-only vendor config route, the vendor Telegram alert and connection helpers, cache readers, the `src/lib/db-types/` type files, and the proof-storage drain and its cron route): the repo file tree with one-line descriptions (moved from `AGENTS.md`); lists the kit checkout routes, including `vendor-decision`; also lists the dashboard shell's nav components and `PageShell` and the dashboard's polled `api/dashboard/` route.
- `DATA-MODEL.md` (includes `vendor_entitlements`, merqo's cached per-vendor plan, the removal of customer details from bookings, the retention of unbooked inquiries, and the `vendor_prefs` onboarding columns `onboarding_dismissed_at` and `qr_previewed_at`, and the `payout_change_history` record): tables, constraints and RLS rules (moved from `AGENTS.md`).
- `meta/` — standing backlog / cross-cutting project-management docs.
- `CONSTITUTION.md` (project invariants), `harness.md` (hooks and merge gates) and `adr/` (decision records).
- `security/`: security notes.
- `superpowers/` — per-feature specs (`specs/`) and implementation plans
  (`plans/`). Granular per-task history for the MVP build itself lives at
  `.superpowers/sdd/` (repo root, outside `docs/`).

## Boundary and coverage

paykit-audit-2026-10-08.md records the security and maintainability review. Dependency fixes and application checks are distinct from database runtime validation; read the migration and concurrency test results before applying the reviewed SQL changes.

The shared list-page pieces (`ListError`, `UrlPager`, `PhoneRow`, `FILTER_SELECT_CLASS`) are listed in `FILE-LAYOUT.md` under `src/components/list/`.

`merqo-ui-login-gaps.md` now refers to the shared `authErrorMessage`, which replaced the local `friendlyAuthError`.
