# Backend & API Audit

## Execution topology (CONFIRMED)

| Layer | Role today |
|---|---|
| NestJS `apps/api` | Health + session identity probe |
| Next.js Route Handlers | Better Auth catch-all; request drafts REST |
| Next.js Server Actions | Projects, analysis, providers, opportunities, proposals, admin |
| `packages/database` | Persistence + authorization-gated queries |
| `packages/worker` | BullMQ category catalog sync |

**Critical finding:** Marketplace “backend” is the **Next BFF + database package**, not Nest controllers.

## NestJS modules

| Module | Endpoints | Auth | Status |
|---|---|---|---|
| HealthModule | `GET /health` | none | **REAL** |
| MeModule | `GET /v1/me` | `SessionAuthGuard` | **REAL** (session resolve only) |
| AuthModule | guard/service for session | Better Auth bridge | **PARTIAL** |
| ConfigModule | env | n/a | **REAL** |
| Projects / Opportunities / Proposals / Providers / Payments | — | — | **MISSING** |

`AppModule` imports only Config, Auth, Health, Me (`apps/api/src/app.module.ts`).

## Next API routes

| Method | URL | Auth | Logic | Status |
|---|---|---|---|---|
| * | `/api/auth/[...all]` | Better Auth handler | Identity | **REAL** |
| GET/POST | `/api/requests/drafts` | Session or anonymous draft cookie | Zod + DB drafts + rate 20/10min | **REAL** |

## Server actions (business API surface)

Located under `apps/web/src/lib/server/`:

| File | Operations | Status |
|---|---|---|
| `auth-actions.ts` | signup, signin, signout, password, org create/switch, invite, accept | **REAL** |
| `workspace-actions.ts` | project CRUD transitions, analysis submit/decide/approve, provider profile | **REAL** |
| `admin-actions.ts` | prepare opportunity, publish | **REAL** |
| `proposal-actions.ts` | draft save, submit, withdraw | **REAL** |
| `locale-redirect.ts` | i18n redirects | **REAL** |

Missing actions: shortlist, reject with reason, accept recommendation, agreement, payment webhooks.

## Validation & errors

- Contracts Zod at form boundaries (`@blinkera/contracts`).
- Domain money regex + `normalizeMoneyAmount`.
- Server actions use `redirectWithMessage` + `unstable_rethrow`; failures logged via `logServerError`.
- Draft API returns JSON errors with `requestId` without SQL leakage (aligned with security.md).

## Authorization pattern

```
session.userId + activeOrganizationId
  → authorizeOrganizationAction(permission)
  OR authorizePlatformAction(permission)
  → query scoped by organizationId / match rows
```

Evidence: `packages/database/src/access.ts`, used by projects/opportunities/proposals modules.

Platform permissions today: `project:review`, `opportunity:read|prepare|publish` only — **no** `proposal:evaluate` / `proposal:shortlist` permissions yet.

## Transactions

Opportunity publish + match insert runs in a DB transaction (`publishOpportunity` in `opportunities.ts`). Proposal versioning uses transactional patterns in `proposals.ts`. CONFIRMED for those paths.

## Idempotency

- Draft attach documented as harmless on repeat (security.md / project code).
- Payment idempotency: **N/A / MISSING** (no payments).
- Publish opportunity: unique on `projectId` prevents duplicate opportunity rows.

## Coupling issues

1. UI tightly coupled to server actions (acceptable for BFF; bad if Nest is supposed to be SoT).
2. Database package contains orchestration (prepare/publish/match) — service layer without Nest.
3. Worker not connected to analysis or matching jobs.

## Endpoint classification summary

| Surface | Classification |
|---|---|
| Nest health/me | REAL (scaffold) |
| Auth HTTP | REAL |
| Drafts REST | REAL |
| Project/analysis/opportunity/proposal via actions | REAL for implemented transitions |
| Evaluation/finance/messaging APIs | MISSING |
| Nest marketplace REST | PLACEHOLDER/MISSING |

## Verdict

Backend **business capability** is further along than Nest suggests. Treating `/health` success as “backend complete” would be false. The real backend is a **modular monolith BFF**; Nest migration is incomplete by design debt, not by accident.
