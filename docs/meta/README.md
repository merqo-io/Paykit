# meta

Cross-cutting project-management docs for paykit — distinct from the
per-feature specs/plans in `docs/superpowers/` and the task-by-task
sdd tracking in `.superpowers/sdd/` (that's granular, per-commit history
for the one MVP build; this is the standing backlog going forward).

## Contents

- `ai-harness-reference.md` — full AI harness description (hooks, permissions, git hooks, CI gates), moved from `AGENTS.md`.
- `templatecentral-adoption-log.md` — templateCentral and Protostar reviews (6.0.4, 7.2.2 and 9.0.2), review history and dated project notes, moved from `AGENTS.md`.

- `2026-08-14-paykit-task-registry.md` — current. Supersedes the 07-17
  registry's status/priority (item numbering kept for continuity). Adds
  T6, the BYO payment preset directory.
- `2026-07-17-paykit-task-registry.md` — paykit's first standing backlog.
  Promotes the "Follow-ups" list buried in
  `docs/superpowers/specs/2026-07-15-paykit-mvp-design.md` into a tracked,
  dated registry — paykit is fully built but has zero integrations calling
  it yet; this is what's actually next. Superseded by the 08-14 doc above.

## Parent

[docs](../README.md)

- `2026-10-10-component-reuse-spec.md`: local/shared component consolidation and verification boundaries.
- `2026-10-24-fresh-eyes-sweep.md`: knip, loading states, duplicates, coverage and the deferred list from the close-out sweep.
- `2026-11-30-competitor-gaps.md`: paykit share of the competitor gap analysis, plus the check that no bank-notification reconciliation is shipped, the 2026-12-01 addition on Hawker POS, Rewardly and EPOS, and the two rows closed by Paykit#298 and Paykit#295.
