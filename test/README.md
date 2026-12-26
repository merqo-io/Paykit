# test

## Purpose

Test surfaces that don't live next to their source file: Vitest's shared
setup, contract tests against the HTTP API surface, and cheap regex-presence
guards against migration drift. Most tests live co-located under `src/`
(`*.test.ts`); this folder is for the ones that don't fit that shape.

## Contents

- `setup.ts` — Vitest global setup: a `ResizeObserver` stub (jsdom has none,
  Radix primitives read element size on mount), the standard RTL `cleanup()`
  after each test, and a raised `asyncUtilTimeout` (10s, matching
  `vitest.config.ts`'s own `testTimeout`) — the default 1s/5s pair was too
  tight for this suite's size under full-run load, causing unrelated tests to
  flake on `waitFor`/`findBy*` timeouts rather than a real assertion failure.
- `fake-admin-db.ts`: in-memory service client for the admin data and page
  tests; it applies filters and ranges and records selected columns.
- `contract/` — HTTP API contract test (mirrors merqo's qkit-metrics
  precedent). See its own README.
- `db/` — regex-presence guards against migration drift. See its own README.
- `client-boundary.test.ts` — static scan of `src/` for a Server Component
  passing a function or component into a client `@merqo/ui` component. React
  cannot serialise it, and neither jsdom renders nor the build catch it.

## Parent

See the repo root [README.md](../README.md) for the full layout.

## Boundary and coverage

server-only.ts supplies the test alias for server-only imports. The schema-presence checks are structural guards, not evidence that database policies or concurrent refunds behave correctly; use the pgTAP and isolation suites for those boundaries.
