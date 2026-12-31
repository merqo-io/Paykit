# AI harness reference

Moved from AGENTS.md. Full description of the hooks, permissions, git hooks and CI gates.

PreToolUse(Read|Edit|Write): normalize Windows and relative paths; hard-block
secret-file reads and writes (environment files except the blank templates,
secret directories and certificate/credential files). Governance and CI/CD
writes require human approval; their reads are allowed. Ordinary application
code, skills and specifications remain unrestricted. The Bash guard continues
to block hook bypasses, protected-branch force pushes and destructive guard edits.
UserPromptSubmit: credential-shaped input is blocked; injection-phrase matches
produce advisory context so quoted security research can proceed.
PreToolUse(Bash) also blocks reading environment files.
PostToolUse: comment-hygiene feedback after every Edit/Write; never blocks.
Stop: typechecks and tests uncommitted changes; exit 2 feeds failures back, at
most three times, then reports `UNVERIFIED:`.
SessionStart (startup|resume|clear|compact): prints the always-on invariants only
(AGENTS.md loads through the `CLAUDE.md` import).
`permissions`: max-privilege — bare-tool `allow` (Bash/Read/Edit/Write/web/Skill/
Task) so common work doesn't prompt; `deny` covers secret reads/edits (`.env.local`
and other `.env.<env>` variants, `./secrets/**` — `.env.example` is the one
whitelisted env file) and irreversible ops (`rm -rf`, `git push --force`/`-f`,
`git reset --hard`, `git clean -fd/-fx`, `git filter-branch`, ref-delete). `ask`
gates `Edit(...)` (covers both Edit and Write) on the medium-security governance
files: `AGENTS.md`, `CLAUDE.md`, `docs/CONSTITUTION.md`, `.claude/harness.json`,
`.claude/settings.json` and its untracked local override. Deny always wins (enforced
even under bypass); it's a guardrail, not a sandbox.
Git hooks (lefthook, `lefthook.yml`): pre-commit lints and formats staged files,
checks the lockfile when `package.json` is staged, scans staged changes with
gitleaks when installed and checks docs and `.env.example`; commit-msg enforces
Conventional Commits; pre-push runs the harness checks, the merge gates, `pnpm
check` and the tests that import a changed file. A clone whose `core.hooksPath`
is set runs no lefthook hooks until it is unset and `pnpm exec lefthook install`
has run. See `../harness.md`.
CI (GitHub Actions): `ci.yml` runs the `.claude/ci-gates.sh` gates (changed-line
coverage >= 80%, changelog, comments, dependency audit, secrets, dead code,
duplication, test budget, bundle budget, smoke and the rest), a
README-freshness check, harness integrity, `e2e` ("e2e (public smoke)", the
Playwright specs in `e2e/`), `db` (pgTAP RLS) and the advisory `mutation`
(Stryker) job. `security.yml` adds a full-history gitleaks scan, the same
fail-closed dependency gate and a dormant CodeQL job. The dependency gate rejects
pnpm-native suppressions; the only suppression path is
`.claude/dep-audit-allow.txt` (`<id> <YYYY-MM-DD> <reason>`, entries expire and
may not be more than 90 days out; `protect-files.sh` asks before edits to it).
Findings that predate a gate are recorded in `.claude/gate-baseline.txt`; only
new ones fail.
RLS isolation: `supabase/tests/rls.test.sql` via `supabase test db`.
Project skills (directory form, `<name>/SKILL.md`): `.claude/skills/` |
Manifest: `.claude/harness.json`
