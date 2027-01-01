# scripts

## Purpose

Repo tooling run outside the app.

## Contents

- `check-route-logging.mjs` fails `pnpm check` when an App Router API handler under `src/app/api` is not wrapped in `withLogging()`.
- `check-*.sh`, `check-comments.{mjs,py}`, `duplicate-tests-ts.mjs`, `scan-secrets.sh`, `test-budget.sh`, `smoke.sh`, `generate-sbom.sh`: one merge gate each, run by `lefthook.yml` and `.claude/ci-gates.sh` (`docs/harness.md`).
- `gate-baseline.sh`, `gate-baselined.sh`: record findings that predate a gate and fail only new ones.
- `gate-ratchet.sh`: refuses a change that weakens a gate compared with the base branch.
- `lib.sh`, `seeded-files.sh`, `seeded-diff.sh`, `run-verify.sh`: shared helpers for the gates and git hooks.
- `set-coverage-floor.sh`, `remove-harness.sh`: run by hand.
- `create-kit-key.mjs` creates a calling-kit bearer key and stores its hash. Existing kit names fail closed unless rotation is explicitly requested. Use the secret rotation runbook for the operational cutover; tests replace randomness and database calls without loading deployment secrets.
- `staging-migrate.sh` applies `supabase/migrations` to the shared staging Supabase project with psql, one transaction per file. Run it inside `postgres:17.6-alpine` with the repo mounted at `/repo` (merqo's `docs/STAGING.md`). With no arguments it bootstraps every file and refuses if the `paykit` schema already exists; with file arguments it applies only those, for the staging-first migration gate.

## Parent

[PayKit](../README.md)
