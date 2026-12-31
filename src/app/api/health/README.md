# health

## Purpose

Liveness probe for monitors and the CI smoke gate. `GET /api/health` answers
`{ status: "ok", timestamp }` with HTTP 200 and reads no database or session,
so it says the server is up, not that its dependencies are.

## Parent

[app](../../README.md)
