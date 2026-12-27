# .claude

## Purpose

Claude Code harness for paykit: hook scripts that enforce guardrails at
tool-call/session boundaries, project skills, the harness integrity manifest,
and its verifier.

## Contents

- `deps-gate.sh` + `dep-audit-allow.txt` — the fail-closed dependency-audit gate run by `security.yml`, and its expiring advisory allowlist, which currently carries one entry: picomatch GHSA-fc5q-39xc-vjpf, expiring 2027-03-18. Each entry carries an expiry date; once it passes the gate fails again, so renew by moving the date forward while no patched release exists, and delete the entry once one does.
- `harness.json` — seeded file paths and SHA-256 baselines. The verifier compares its guarded subset against committed HEAD blobs; it does not inspect uncommitted guard edits. Of the workflows, only `ci.yml` is listed.
- Hash note: the `harness.json` hashes were regenerated for the mutation-gate change to `.github/workflows/ci.yml` (type-only `src/lib/db-types/` skipped).
- Hash note: husky's `pre-push` runs `pnpm exec vitest run --reporter=dot` (compact output) after `verify-harness.sh` and `pnpm run check`; only the `.husky/lib/pre-push.sh` hash changed for it.
- `.harness-base/` — as-seeded mirror of every enforcement-layer file (hooks, `settings.json`, husky, `.gitleaks.toml`, `ci.yml`, the verifier scripts, project skills), used as the 3-way-merge base when a future templateCentral re-sync needs to combine upstream changes with this repo's own edits without clobbering either. Deliberately excludes `AGENTS.md` — it's genuinely customized for this repo's Supabase stack with no legitimate seeded baseline to snapshot.
- `comment-hygiene-patterns.txt` — the shared change-narration/oversized-comment pattern list read at runtime by `hooks/post-edit-comment-check.sh`, `.husky/lib/comment-hygiene.sh`, and the `comment-hygiene` CI job — one canonical copy instead of three
- `hooks/` — the lifecycle scripts `settings.json` wires up (see `hooks/README.md`)
- `regen-harness.sh` — human-run-only: rewrites every `origin_hash` in `harness.json` to match the committed (`HEAD`) content, blessing an intentional harness edit; `protect-files.sh` requires human approval before an agent can even edit it. Commit the harness change first, since it hashes `HEAD`, not the working tree. On Windows run it through Git Bash (`& "C:\Program Files\Git\bin\bash.exe" .claude/regen-harness.sh`) — a bare `bash` from PowerShell resolves to WSL's, which fails without a distro. It refreshes every seeded hash, including files `verify-harness.sh`'s guard pattern does not enforce (e.g. `AGENTS.md`), so a regen can also silently accept older unguarded drift
- `settings.json` — wires each script in `hooks/` to a Claude Code lifecycle event (PreToolUse, PostToolUse, Stop, SubagentStop, SessionStart, UserPromptSubmit) and sets tool `permissions` (allow/deny/ask) and skill overrides. Hook commands are shell-form (`"command": "bash .claude/hooks/x.sh"`, no `args`) rather than exec-form (`"command": "bash", "args": [...]`) — exec-form does a raw PATH lookup for `bash`, which on Windows can resolve to the System32 WSL launcher stub ahead of Git Bash and fail if no WSL distro is installed.
- `skills/` — project skills (`next-verify`, `supabase-migrate`; the latter applies migrations and leaves DB types to be edited by hand)
- `verify-harness.sh` — harness integrity sensor: hashes committed HEAD blobs for every seeded file matched by a path guard and compares to `harness.json`'s `origin_hash` baseline; read-only, exits non-zero on drift; run by CI and husky's `pre-push` hook

## Connectivity

`settings.json` is the wiring diagram: it maps each Claude Code lifecycle
event to a script in `hooks/`, so a hook script does nothing until
`settings.json` references it. `harness.json`'s `seeded_files` list is the
source of truth for which of those hook scripts (plus `settings.json`
itself, the husky/gitleaks/CI config) count as "enforcement layer" —
`verify-harness.sh` hashes each guarded path at committed HEAD and fails if it differs from the
recorded `origin_hash`.

An intentional edit to a guarded file, including `.github/workflows/ci.yml`, must refresh that file's `origin_hash` in the same change. Commit the edit, have a human run `regen-harness.sh`, then commit `harness.json`. `bash .claude/verify-harness.sh` checks the result, and both CI and husky's `pre-push` run it.

`.harness-base/` mirrors the seeded harness files and holds no READMEs; the CI README-freshness gate skips it.

`AGENTS.md` keeps only a summary of this harness; the full reference is `docs/meta/ai-harness-reference.md`. After `AGENTS.md` changes, its `origin_hash` in `harness.json` must be updated.

## Parent

[paykit](../README.md)
