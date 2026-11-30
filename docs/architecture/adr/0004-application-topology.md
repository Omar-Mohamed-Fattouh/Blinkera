# ADR 0004 — Application topology (Next.js + NestJS + worker)

## Status

Accepted (2026-11-30)

## Context

The new master directive requires independently deployable Next.js web, NestJS API, and worker applications. The repository currently runs a modular monolith: Next.js App Router owns UI, server actions, and REST route handlers; BullMQ lives in `packages/worker`.

## Decision

Adopt the directive’s three-runtime topology as the **target**:

1. `apps/web` — Next.js App Router for public site, customer/provider dashboards, and admin UI. Prefer Server Components. Call NestJS for business-critical mutations as domains migrate.
2. `apps/api` — NestJS REST API owning marketplace, commercial, authorization, and financial rules. OpenAPI published from NestJS.
3. `apps/worker` (NestJS or Nest-compatible process) — BullMQ processors for AI, matching, notifications, expirations, reconciliation. The existing `packages/worker` category sync moves under this app during Phase 2.

Until a domain module is migrated, Next.js may keep the current verified handlers. Migration is domain-by-domain, with contracts in `@blinkera/contracts` shared by both runtimes.

## Consequences

- Phase 2 must scaffold NestJS without breaking the verified web build.
- Critical commission, proposal selection, and authorization logic must not remain only in React.
- Duplicate business rules across Next and Nest are forbidden; extract to `packages/domain` or Nest domain services.
