# System architecture overview

**Date:** 2026-11-30  
**Supersedes in intent:** older “modular monolith only” notes where they conflict with ADRs 0004–0008  
**Companion:** [DECISIONS.md](./DECISIONS.md), [Domain model](./DOMAIN_MODEL.md), [ERD](./ERD.md)

## 1. Target runtime architecture

```text
┌─────────────┐     HTTPS/cookies      ┌──────────────────┐
│  apps/web   │ ─────────────────────► │    apps/api      │
│  Next.js    │   session + REST/JSON  │    NestJS        │
│  UI + BFF   │                        │  domain modules  │
└─────────────┘                        └────────┬─────────┘
       │                                        │
       │ Better Auth session                    │ Drizzle
       ▼                                        ▼
┌─────────────┐                        ┌──────────────────┐
│ PostgreSQL  │ ◄───────────────────── │  packages/*      │
│             │                        │ domain/contracts │
└──────┬──────┘                        │ database/auth/ai │
       │                               └──────────────────┘
       │                                      ▲
┌──────▼──────┐     BullMQ/Redis              │
│ apps/worker │ ──────────────────────────────┘
│ job runners │
└─────────────┘
```

### Responsibilities

| Runtime | Owns |
|---|---|
| `apps/web` | UX, Server Components, progressive BFF during migration |
| `apps/api` | Business-critical REST, guards, DTOs, OpenAPI, financial and marketplace rules |
| `apps/worker` | Async jobs: AI, matching, email, expirations, reconciliation |
| `packages/domain` | Pure policies, state machines, scoring weights interfaces |
| `packages/database` | Drizzle schema, migrations, repositories |
| `packages/auth` | Better Auth factory + session verification helpers |
| `packages/contracts` | Zod DTOs shared by web and API |
| Future packages | `ai`, `payments`, `notifications`, `storage`, `ui`, `observability` |

## 2. Current runtime (as-is)

- `apps/web` (full UI + current business handlers), `apps/api` (NestJS health scaffold only), `packages/worker` (BullMQ category sync).
- Business mutations for drafts/projects/providers still run in Next.js server actions and route handlers.
- This is an accepted interim state (ADR 0004) until NestJS modules absorb those domains.

## 3. Layering rules

1. UI never computes commissions, awards proposals, or trusts client-supplied roles.  
2. Domain state transitions are explicit and tested.  
3. Infrastructure (DB, Redis, S3, Paymob, OpenAI) is behind ports/adapters.  
4. AI outputs are validated with Zod and require human/customer approval where specified.  
5. Multi-tenant queries always constrain by server-resolved organization / membership.

## 4. Data stores

| Store | Use |
|---|---|
| PostgreSQL | System of record |
| Redis | Queues, rate limits (future distributed), caches with care |
| S3-compatible | Private documents, signed URLs |
| Email provider | Production delivery; outbox only for local/dev |

## 5. Security baseline

See [threat model](../security/THREAT_MODEL.md). Highlights: server authz, IDOR prevention, webhook signatures, upload validation, prompt-injection isolation, audit logs for admin and financial actions.

## 6. Deployment sketch

- Local: Docker Compose for Postgres + Redis (+ MinIO later); apps via pnpm.  
- CI: migrate, seed, lint, typecheck, test, build, worker smoke.  
- Production: independently deployable web/api/worker; secrets via managed store; no sample auth secrets.
