# ADR 0010 — Nest API readiness while marketplace still uses Next BFF

## Status

Accepted — 2026-12-02

## Context

SYSTEM_DESIGN targets Next.js web + NestJS API + worker. Today the working marketplace still runs through Next server actions into `@blinkera/database`. Nest exposes `/health` and authenticated `/v1/me` only. Audit BL-008 flagged Nest health reporting `auth:disabled` / `database:missing` in local runs without API env.

## Decision

1. **Keep Nest private for marketplace domains** until a domain is deliberately migrated off the Next BFF. Do not pretend Nest owns projects/opportunities yet.
2. **`/health` must be honest:** report env configuration plus a live DB ping when `DATABASE_URL` is present (`ok` / `unreachable`), and report auth as `ready` only when Better Auth env is configured (session guard + `/v1/me` are wired).
3. Missing env remains a valid local state (`missing` / `disabled`) — not a fake green.

## Consequences

- Local Nest without `.env` still shows missing/disabled — correct.
- With the same auth/DB env as web, Nest health can show `auth:ready` and `database:ok`.
- Marketplace IDOR coverage stays on database helpers (BL-009) until Nest owns those routes.

## Update — 2026-12-02 (CIP-5 / BL-030)

- First marketplace read domain migrated: `GET /v1/projects` (session + active org + `project:read` via `listProjects`).
- Health reports `marketplaceApi: { status: 'partial', migrated: ['projects'], remaining: 'next_bff' }`.
- Web `/projects` prefers Nest via `BLINKERA_API_BASE_URL` (default local `:3001`) and falls back to the interim BFF when Nest is unreachable.
- `database` → `@blinkera/ai` inversion remains open for a follow-up slice (analysis still called from database repositories).
