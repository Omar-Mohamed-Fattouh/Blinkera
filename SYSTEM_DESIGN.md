# Blinkera System Design

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md)  
**ADRs:** [docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md)  
**Design system:** [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)  
**Requirements:** [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) · [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md)

## 1. Product architecture

Blinkera is an AI-powered **business solutions and provider sourcing** platform. A customer states an outcome in plain language; AI identifies what they need across categories; Operations validates; the platform publishes **separate opportunities per approved requirement**; providers propose; AI evaluates per opportunity; humans shortlist; Blinkera records commercial outcomes and commissions.

Canonical vision: [docs/product/BLINKERA_PRODUCT_VISION.md](docs/product/BLINKERA_PRODUCT_VISION.md).

**Critical domain rule:** one Business Project → many Requirements → many Opportunities (not one mega-post to every provider).

## 2. Four-directory topology

| Directory | Responsibility |
|---|---|
| `frontend/` | Next.js UI: public site, registration, Buyer/Provider/Operations/Admin workspaces, i18n/RTL |
| `backend/` | NestJS business API: auth integration, authorization, orchestration, OpenAPI |
| `ai/` | Model adapters, prompts, structured workflows, usage/cost tracking |
| `database/` | Drizzle schema, migrations, repositories, seeds |

Supporting shared packages remain under `packages/`:

- `auth` — Better Auth factory
- `config` — environment parsing
- `contracts` — API/input Zod contracts
- `domain` — pure domain rules and status machines
- `worker` — BullMQ jobs

## 3. Dependency boundaries

```text
FRONTEND  --HTTP/typed API-->  BACKEND
                                 |    \
                                 v     v
                                AI   DATABASE

packages/domain  <- used by backend, database, ai, frontend (display-safe only)
packages/config  <- used by all runtimes
packages/auth    <- used by frontend auth routes and backend session verification
packages/contracts <- shared request/response schemas
packages/worker  -> database, config, domain
```

Rules:

- Frontend must not own commercial rules or talk to PostgreSQL in the target state.
- Backend orchestrates workflows and calls AI + database repositories.
- AI must not write business decisions or access the production database directly.
- Database must not depend on frontend or Nest controllers.
- No circular package dependencies.

**Current interim exception:** `frontend` still uses server actions + `@blinkera/database` as a BFF for marketplace slices not yet migrated into Nest modules. Migration is incremental and deliberate.

**Current smell to remove:** `database` imports `@blinkera/ai` for project analysis. Target: backend (or worker) calls AI, then persists via database repositories.

## 4. Authentication and authorization

- Identity: Better Auth (email/password). Email verification optional until a real provider is configured.
- Sessions: HTTP-only cookies; Nest `SessionAuthGuard` validates via shared auth service.
- Tenancy: organization memberships loaded server-side; never trust client-supplied org/role.
- Roles: organization roles + platform/ops roles from domain authorization matrix.
- MVP does not require email verification; passwords remain hashed by Better Auth.

## 5. Main business entities

Users, Sessions, Organizations, Memberships → Profiles (buyer/provider) → **Business Projects** → **Analyses** (+ facts/assumptions/items) → **Requirements** (multi-category needs) → **Opportunities** (one per publishable requirement; `requirement_id`) → Matches → Proposals, Evaluations, Shortlists → Negotiations, Agreements → Transactions, Commission Policies, Ledger → Notifications, Audit, AI usage.

Categories are admin-manageable taxonomy rows (seeded from domain catalog; hierarchical `parent_slug` supported).

## 6. Database strategy

- PostgreSQL + Drizzle ORM.
- Versioned SQL migrations under `database/drizzle/` (preserve history; never rewrite applied migrations).
- Decimal-safe money columns; append-leaning commission ledger.
- Organization-scoped access helpers in `database/src/access.ts`.

## 7. API strategy

- NestJS modules under `backend/src/modules/` as domains migrate.
- OpenAPI via `@nestjs/swagger`.
- Validated DTOs / Zod contracts at boundaries.
- Frontend typed clients grow as Nest owns endpoints.
- Until migration completes, existing Next server actions remain the interim BFF.

## 8. AI strategy

- Package `@blinkera/ai` owns adapters and workflows.
- Structured outputs validated with Zod.
- Versioned prompts; usage and cost recorded.
- Providers:
  - `deterministic_dev` — labeled structured fallback
  - `python_nlp` — local FastAPI ML/NLP service under `ai/python` (TF-IDF + Logistic Regression category model + entity/gap extraction)
  - `openai` — when `OPENAI_API_KEY` is set
- Python NLP analyzes only; persistence remains in `database/` via the existing analysis repository.
- AI never invents providers, quotations, credentials, or auto-awards contracts.

## 9. Background jobs

- Redis + BullMQ via `packages/worker`.
- Suitable for AI jobs, matching, notification fan-out, payment reconciliation (later).
- Do not introduce Kafka/K8s/microservices without demonstrated need.

## 10. Files, messaging, notifications

- Private object storage planned (S3-compatible); product attachment ACL exists for CFM tickets/messages; durable blob store not production-wired.
- Unified conversations + support tickets + controlled buyer–provider unlock (CFM migrations `0026`–`0028`).
- Negotiation threads remain an early commercial communication record.
- In-app notifications table + repository exist; expand event coverage incrementally.

## 11. Commission model

Configurable policies including progressive tiers with immutable versions (`commission_policy_versions`). Experimental demo progressive schedule lives in domain constants — not final legal terms.

Also retain flat/hybrid hypotheses (buyer success fee 0%, default provider ~5%, optional managed-service 1–2%) as editable policy rows.

Calculate against agreed transaction basis only. Sandbox payment port only until Paymob (or equivalent) is configured. No escrow claims without licensed arrangements.

## 12. Security boundaries

- Server-side authz and tenant isolation
- Input validation
- Secrets only in server env
- Safe error messages
- Audit-friendly commercial version history
- Rate limiting and monitoring in hardening phase

## 13. Observability and performance

- Structured logs and correlation IDs (hardening)
- Job metrics via worker
- Index hot query paths (org + status, opportunity deadlines)
- Avoid N+1 on proposal comparison lists

## 14. Deployment

- Simplest reliable topology: Web + API + Worker + PostgreSQL + Redis
- Docker Compose for local infra
- CI: migrate, seed, lint, typecheck, test, build, worker smoke

## 15. Important trade-offs

| Decision | Choice | Why |
|---|---|---|
| Modular monolith | Yes | Matches team size and product stage |
| Four top folders + `packages/` | Yes | Clear app boundaries without premature microservices |
| Keep Better Auth | Yes | Working identity; avoid dual auth systems |
| Interim web BFF | Temporary | Preserve verified slices while Nest modules land |
| Deterministic AI fallback | Required | Honesty when model credentials are absent |

## 16. Journey summaries

Canonical beginner journey: [docs/product/BEGINNER_BUSINESS_JOURNEY.md](docs/product/BEGINNER_BUSINESS_JOURNEY.md).

**Buyer / beginner:** homepage dual path → guided situation profile → opportunity discovery → validation → model/finance/roadmap → project + sourcing requirements → publish → real proposals → compare/select → execute → grow.

**Provider:** register → company/capabilities → discover opportunity → propose → track.

**Operations:** review queue → request info / approve → publish opportunity → review proposals → shortlist → support commercial records.

Product principle: one meaningful question at a time; never overwhelm; never invent market stats, supplier capabilities, or guaranteed profits.
