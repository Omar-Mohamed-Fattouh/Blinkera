# Blinkera QA Test Strategy

**Audit date:** 2026-12-02

## Current testing architecture

| Layer | Tooling | Location | Notes |
|---|---|---|---|
| Unit / domain | Vitest | `tests/*.test.ts` | Commerce fees, authorization, scoring, analysis, opportunities, proposals, negotiations, notifications, signup intent |
| Integration | Vitest + DB | `tests/*.integration.test.ts` | Auth, projects, opportunities, database |
| Backend | Vitest | `backend/src/**/*.test.ts` | Health + session guard |
| CI | GitHub Actions | `.github/workflows/ci.yml` | migrate, seed, `pnpm check`, worker smoke, `pnpm audit --audit-level=high` |
| Browser E2E | **Missing as first-class suite** | Manual Cursor browser this audit | Playwright not established as product E2E |

Root scripts: `pnpm test`, `pnpm run check`, `pnpm run worker:smoke`.

## Environments

| Env | Purpose | Data |
|---|---|---|
| Local Docker Postgres | Dev + this audit | Seeds + demo marketplace |
| CI Postgres/Redis services | PR quality | Ephemeral |
| Production | **Out of scope** | Do not test destructively |

## Test accounts (local only)

| Account | Password (local seed) | Role |
|---|---|---|
| `ops@blinkera.local` | `BlinkeraOpsLocal1!` | Ops Admin (marketplace writes) |
| `ceo@blinkera.local` | `BlinkeraCeoLocal1!` | CEO intelligence (`commerce:read` only) |
| `buyerN@demo.blinkera.local` | `DemoBuyerLocal1!` | Demo buyers |
| `providerN@demo.blinkera.local` | `DemoProviderLocal1!` | Demo providers |

Do not reuse these credentials outside local/dev.

## Manual scenarios (priority)

1. Buyer: register → org → create project → analysis → accept needs → send to ops  
2. Ops: prepare per requirement → publish → verify matches  
3. Provider: list profile → see matches → draft/submit proposal  
4. Ops: evaluate → shortlist → buyer recommendations  
5. Ops: agreement → fee preview → ledger post (no payment claim)  
6. Authz: buyer cannot access `/admin`; unauth redirects  
7. i18n: critical flows EN + AR RTL  
8. NLP golden set (10 briefs in `AI_QUALITY_REPORT.md`)

## Automated approach (recommended)

### Phase A — stabilize unit/integration
- Keep Vitest domain tests green.
- Add IDOR/cross-tenant cases for project/opportunity/proposal IDs.
- Add NLP contract tests behind optional service.

### Phase B — Playwright smoke (new)
- Auth login helpers for ops/buyer/provider.
- Smoke: home, login, buyer projects list, ops desk, provider opportunities.
- Capture screenshots on failure into `screenshots/ci/`.

### Phase C — CI gates
- Existing `pnpm check` retained.
- Optional NLP job when Python service available.
- Block merge on hydration-sensitive component tests once fixed.

## Coverage inventory (existing files)

- `tests/authorization.test.ts`
- `tests/ai-project-analysis.test.ts`
- `tests/commerce*.test.ts`
- `tests/opportunities*.test.ts`
- `tests/proposals*.test.ts`
- `tests/proposal-scoring.test.ts` / `proposal-ranking.test.ts`
- `tests/negotiations.test.ts`
- `tests/notifications.test.ts`
- `tests/projects*.test.ts`
- `tests/requirements-ops.test.ts` / `requirement-engine.test.ts`
- `tests/auth.integration.test.ts`
- `tests/signup-intent.test.ts`
- `tests/server-env.test.ts`
- backend health/session tests

**Note:** File count ≠ product quality. Many journeys are still manual-only.

## What this audit could not execute

- Lighthouse scores (not run; do not invent)
- axe-core full scan
- OpenAI live key path
- Payment provider
- Full Playwright suite (not installed as project standard)
- Softa interactive login (no password)
- Exhaustive responsive screenshot matrix (browser window paint blocked for some captures)
