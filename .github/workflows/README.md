# workflows

## Purpose

GitHub Actions CI pipelines: `ci.yml` (harness integrity, check, unit tests,
coverage gate, build, e2e public smoke, mutation, db migrations + RLS, changelog gate,
README-freshness gate, comment-hygiene gate) and `security.yml` (gitleaks
secret scan, dependency audit).

Every job sets `timeout-minutes` (10 by default, 30 for CodeQL, 60 for mutation)
so a hung runner fails fast. `ci.yml` and `security.yml` use a workflow-level
`concurrency` group per PR that cancels superseded runs on `pull_request` events
only, never on pushes or the weekly schedule.

## Contents

- `ci.yml`: triggers on push to `main` and `staging` and on every PR. Jobs: `test`
  ("check + unit": harness integrity and the base-branch harness check, the
  `.claude/ci-gates.sh` gates, `pnpm check`, the test suite with coverage and the
  changed-line coverage gate against the PR base); `db` ("db (migrations + pgTAP
  RLS)"); `build` ("build (next build)": the build with dummy Supabase values, the
  bundle budget and the smoke check; it sets a fixed fake
  `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` so the measured bundle size does not move
  between builds); `e2e` ("e2e (public smoke)": Chromium and the specs in `e2e/`
  against `pnpm dev`); `mutation` ("mutation (changed lib)": advisory Stryker on
  the changed `src/lib` files, without deleted paths and type-only
  `src/lib/db-types/`, skipped on `staging` -> `main` promotions, which together
  can exceed the time limit); `readme-freshness` (PR-only: a folder whose files
  changed needs its `README.md` in the diff; skippable via `skip-readme-check`).
- `security.yml`: gitleaks secret scan and the fail-closed `.claude/ci-gates.sh
  deps` dependency audit, on push to `main` and on every PR. Its weekly schedule
  runs only the CodeQL job, which is disabled for private repositories. The
  gitleaks job installs the pinned release binary and checks its SHA-256, because
  gitleaks-action needs a paid license on organization-owned repos.

- `staging-sync.yml`: on push to `main` (or a manual run), fast-forwards the
  `staging` branch to `main` after a staging -> main promotion (merge commit).
  Vercel's git integration deploys `staging` to `paykit-staging.merqo.io` on
  every push, so no deploy hook is used. Fast-forward only: a diverged
  `staging` fails the job instead of being overwritten. The push uses the
  `merqo-staging-sync` GitHub App token (org secrets `STAGING_SYNC_APP_ID` and
  `STAGING_SYNC_APP_PRIVATE_KEY`), because a ruleset limits `staging` pushes to
  that app; the job itself has only `contents: read`.

## Connectivity

`ci.yml`'s `test` job depends on `.claude/verify-harness.sh` and
`.claude/harness.json` (see `.claude/README.md`) staying in sync.
`security.yml` is what the `pre-commit` secret scan mirrors locally.

The `readme-freshness` gate skips `.claude/.harness-base/`, a snapshot of seeded harness files with no READMEs of its own.

## Parent

[.github](../README.md)

The unit suite runs once with coverage. Vitest enforces at least 80% statements, branches, functions and lines over production source.
