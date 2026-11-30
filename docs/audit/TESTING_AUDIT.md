# Testing & Quality Audit

**Audit execution date:** 2026-11-30  
Results below were produced during this audit. No source changes were made to force green builds.

## Test inventory

### Root Vitest (`tests/`)

| File | Focus |
|---|---|
| `authorization.test.ts` | Role permission matrix |
| `requirement-engine.test.ts` | Categories + deterministic drafts |
| `projects.test.ts` / `projects.integration.test.ts` | Project domain + DB |
| `opportunities.test.ts` / `opportunities.integration.test.ts` | Eligibility + publish/match |
| `auth.integration.test.ts` | Auth/org isolation |
| `database.integration.test.ts` | Migrations on PGlite |
| `server-env.test.ts` | Env parsing |

### API Vitest (`apps/api`)

| File | Focus |
|---|---|
| `health.controller.test.ts` | Health |
| `session-auth.guard.test.ts` | Guard |

### Absent

- Frontend component/RTL tests  
- Playwright/Cypress E2E for browser journey  
- Proposal evaluation tests (feature absent)  
- Payment/webhook tests  
- Live AI evaluation harness  
- Load/security scanning beyond `pnpm audit` in CI  

## Commands run in this audit

| Command | Result | Exit | Notes |
|---|---|---|---|
| `pnpm --filter @blinkera/web typecheck` | pass | 0 | After i18n work |
| `pnpm --filter @blinkera/api typecheck` | pass | 0 | |
| `pnpm --filter @blinkera/api test` | 2 files / 3 tests pass | 0 | |
| `pnpm test` (root) | 9 files / 31 tests pass; then API tests | 0 | |
| `pnpm --filter @blinkera/web lint` | pass | 0 | |
| `pnpm --filter @blinkera/api lint` | pass | 0 | |
| `pnpm run build` / `pnpm run check` | **NOT RUN** this pass | — | Timeboxed; CI defines `check` |
| Docker Compose up | **NOT RUN** | — | Historical blocker: Docker unavailable in some envs; local Postgres on :5433 used in prior cycles |
| Live OpenAI call | **NOT RUN** | — | No key; not implemented |
| Browser E2E automated | **NOT RUN** | — | Manual browser verification cited in IMPLEMENTATION_LOG only |

## CI configuration (CONFIRMED)

`.github/workflows/ci.yml`:

1. Postgres 18 + Redis services  
2. `pnpm install --frozen-lockfile`  
3. `db:migrate` + `db:seed`  
4. `pnpm run check` (lint, typecheck, test, build)  
5. `worker:smoke` with Redis  
6. `pnpm audit --audit-level=high`  

CI status on latest main: **UNVERIFIED in this audit session** (not fetched from GitHub Actions UI).

## Coverage assessment

| Area | Coverage quality |
|---|---|
| Domain status/eligibility | Good unit tests |
| DB migrations + isolation | Good PGlite integration |
| Nest marketplace | N/A (no modules) |
| Server actions | Indirect via DB tests; limited direct action tests |
| i18n | No automated locale tests |
| Security abuse cases | Partial (draft rate limit in code; not heavily tested) |

## Honesty check vs progress docs

PROJECT_STATUS claims browser-verified opportunity→proposal journey. That is **manual verification evidence in IMPLEMENTATION_LOG**, not an automated E2E in CI. Classification: **VERIFIED (manual)** ≠ **TESTED (automated E2E)**.

Treat `PROJECT_STATUS.md` / `NEXT_TASKS.md` as current. `REQUIREMENTS_CHECKLIST.md`, `IMPLEMENTATION_ROADMAP.md`, `docs/architecture/ERD.md`, and parts of `DOMAIN_MODEL.md` / `SYSTEM_DESIGN.md` still mark analysis/opportunity/proposal work as missing — **stale relative to migrations 0003–0005**.

Backend explore subagent for this audit was blocked by the provider; Nest/DB/AI conclusions in this pack were produced from direct repo inspection instead.

## Verdict

Quality gates for the **current codebase slice** are healthy (lint/typecheck/unit+integration pass). Testing is **not** sufficient for production brokerage or AI claims. Highest testing priority after scoring feature: encode the browser journey as E2E and add tenant isolation tests for proposals.
