# Repository Structure Audit

## Root layout (CONFIRMED)

```
Blinkera/
  AGENTS.md
  README.md
  package.json                 # pnpm scripts: dev, build, test, db:*, check, worker
  pnpm-workspace.yaml          # apps/*, packages/*
  docker-compose.yml           # postgres:18 + redis:8 (loopback ports)
  .env.example                 # DATABASE_URL, Redis, Better Auth, EMAIL_*, OPENAI_API_KEY (empty)
  eslint.config.mjs
  vitest.config.mts
  tsconfig.json
  apps/
    api/                       # NestJS API scaffold
    web/                       # Next.js App Router product UI + BFF
  packages/
    auth/                      # Better Auth factory
    config/                    # env parsing
    contracts/                 # Zod schemas at boundaries
    database/                  # Drizzle schema, migrations, data access
    domain/                    # pure business rules
    worker/                    # BullMQ category sync only
  docs/                        # architecture, progress, prompts, engineering, audit/
  tests/                       # root Vitest suite (PGlite + domain)
  scripts/
  drizzle/                     # legacy/root drizzle artifacts (also packages/database/drizzle)
  .github/workflows/ci.yml
  .github/prompts/
```

Excluded from tree: `node_modules`, `.next`, `.local-pgdata`, build outputs.

## Applications

| Path | Responsibility | Active? | Real implementation? | Notes |
|---|---|---|---|---|
| `apps/web` | Product UI, Better Auth routes, server actions, draft API | Yes | Yes for marketplace slice | Primary runtime for business workflows |
| `apps/api` | NestJS `/health`, `/v1/me`, Swagger | Yes (scaffold) | Minimal | No projects/opportunities/proposals modules |

**Missing app:** dedicated Nest worker app (ADR 0004 mentions worker; code lives in `packages/worker`).

## Packages

| Package | Responsibility | Used by | Boundary quality |
|---|---|---|---|
| `@blinkera/domain` | Categories, requirements draft builder, project/opportunity/proposal/provider status machines, authz matrices, deterministic analysis, money normalize, eligibility | web, database, tests | Strong — keep |
| `@blinkera/contracts` | Zod for auth forms, projects, proposals, requests | web | Good |
| `@blinkera/database` | Schema, migrations 0000–0005, access/projects/analysis/opportunities/proposals/providers/catalog | web, worker, tests | Strong; currently also “service layer” |
| `@blinkera/auth` | `createBlinkeraAuth` | web, api | Good |
| `@blinkera/config` | Env parsers | all apps | Good |
| `@blinkera/worker` | BullMQ category catalog sync | CLI/CI smoke | Narrow; not product workflow |

## Documentation

| Area | Path | Reality |
|---|---|---|
| Progress | `docs/progress/*` | Mostly accurate; inventory/README lag |
| Architecture / ADRs | `docs/architecture/*` | Target topology ahead of Nest reality |
| Engineering | `docs/engineering/*` | Useful; security.md partially ahead of/aligned with drafts API |
| Prompts | `docs/prompts/*` | Directive authority |
| Audit | `docs/audit/*` | This investigation |

## Duplication / drift

| Finding | Evidence | Assessment |
|---|---|---|
| Business logic in Next, not Nest | `apps/web/src/lib/server/*` vs `apps/api/src/app.module.ts` | Architectural debt vs ADR 0004 |
| Root `drizzle/` and `packages/database/drizzle/` | both exist | Prefer package path as SoT (TECHNICAL INFERENCE: root may be legacy) |
| Prompt registry unused by model runtime | `apps/web/src/lib/prompt-registry.ts` | Dead product capability; documentation artifact |
| README understates opportunities/proposals/i18n | `README.md` vs PROJECT_STATUS | Doc drift |

## Empty / stub areas

- Nest marketplace modules: **absent** (not empty dirs — simply not created).
- Payment / agreement / notification packages: **absent**.
- AI provider package: **absent** (`packages/ai` planned in docs; not created). Dedicated `apps/worker` Nest app: **absent** (worker is `packages/worker` only).
- Empty directories on disk: `docs/api/`, `docs/database/`, `docs/deployment/`, root `drizzle/` (+ meta), root `scripts/`, `apps/web/scripts/`.
- Orphan stub file: `apps/web/src/lib/prompt-registry.ts` (zero importers).

Source supplement: [Structure explore](2119ea76-a346-4918-b266-27305e2fb706).

## Dependency direction (healthy)

`web/api/worker` → `contracts/domain/database/auth/config`  
Domain does not import web. Database imports domain for rules. This is correct modular-monolith orientation.

## Inconsistent naming

- Routes use English plurals (`/opportunities`, `/proposals`); org kinds use `platform` for ops UI labeled “Administration”.
- Analysis “adapter” vs product language “AI” carefully separated in UI — good.

## Verdict

Structure is a **credible modular monorepo** with clear packages. The critical structural issue is not folder chaos — it is that **the declared Nest API boundary is not yet the execution path** for marketplace features.
