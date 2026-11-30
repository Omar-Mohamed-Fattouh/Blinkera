# BLINKERA — FULL REPOSITORY AUDIT (COMPLETE COPY)

**Audit date:** 2026-11-30
**Purpose:** Single file containing every audit deliverable for copy/paste.
**Source folder:** `docs/audit/`

## Table of contents

1. EXECUTIVE_SUMMARY.md
2. REPOSITORY_STRUCTURE.md
3. FRONTEND_AUDIT.md
4. BACKEND_AUDIT.md
5. DATABASE_AUDIT.md
6. AI_AUDIT.md
7. SECURITY_AUDIT.md
8. TESTING_AUDIT.md
9. ARCHITECTURE_REVIEW.md
10. FEATURE_COMPLETENESS_MATRIX.md
11. ISSUES_AND_TECHNICAL_DEBT.md
12. RECOMMENDED_ROADMAP.md

---

<!-- BEGIN EXECUTIVE_SUMMARY.md -->

# Blinkera Full Repository Audit — Executive Summary

**Audit date:** 2026-11-30  
**Scope:** Entire monorepo (apps, packages, docs, tests, CI). Audit-only; no application code changes.  
**Evidence standard:** CONFIRMED FACT unless marked TECHNICAL INFERENCE or UNVERIFIED.

## Overall condition

Blinkera is a **serious early-stage brokerage product**, not a marketing prototype and not a production marketplace.

A real vertical slice exists and has been exercised in browser (documented in progress logs): customer project → deterministic analysis → approve → ops prepare/publish opportunity → category match → provider proposal draft/submit. Identity, tenancy, and money-string handling for proposals are thoughtfully designed for the slice that exists.

Everything after proposal submission (evaluation, shortlist, customer recommendation, agreement, commissions, payments, live AI, messaging, disputes) is **absent or status-machine-only**.

The NestJS API is a **scaffold** (`/health`, `/v1/me`). Marketplace business logic lives in **Next.js server actions + `packages/database`**, which conflicts with the declared target topology (ADR 0004) but is currently the working path.

## What Blinkera currently is

- pnpm monorepo: `apps/web` (Next.js App Router + next-intl AR/EN), `apps/api` (NestJS scaffold), packages for domain/contracts/database/auth/config/worker.
- Better Auth email/password + organizations with `kind` ∈ {customer, provider, platform}.
- Drizzle/Postgres migrations **0000–0005** covering auth, drafts, projects, analysis, opportunities, matches, proposals.
- Deterministic “analysis” adapter `deterministic_dev` (explicitly not a live model).
- Deterministic provider eligibility: listed profile + shared category slug.
- Bilingual UI shells (`/en`, `/ar`, RTL) for the existing pages.
- CI with Postgres/Redis, migrate, seed, lint/typecheck/test/build, worker smoke, `pnpm audit`.

## What Blinkera is not yet

- An AI-powered marketplace (no live model calls; `OPENAI_API_KEY` unused).
- A complete brokerage through recommendation, contract, and settlement.
- A NestJS domain API for marketplace aggregates.
- Production-ready email, payments, file vault, MFA, or distributed abuse controls.
- Escrow / Paymob / split settlement (not present; correctly blocked in progress docs).

## Main architectural strengths

1. Clear aggregate separation: **project ≠ opportunity ≠ proposal** (ADR 0008) reflected in schema and UI copy.
2. Domain package owns status machines, eligibility, categories, money normalization.
3. Server-side permission checks via `authorizeOrganizationAction` / `authorizePlatformAction` before mutations.
4. Honest labeling of deterministic analysis (not sold as live AI in UI strings).
5. Decimal-safe proposal amounts as validated strings + SQL check (not IEEE float).
6. Progress docs that already admit gaps (PROJECT_STATUS honest gaps section).

## Main weaknesses

1. **Topology split:** Working product path bypasses Nest; API is ornamental for marketplace.
2. **AI gap:** Schema allows `openai` adapter; implementation only calls `buildDeterministicProjectAnalysis`.
3. **Incomplete proposal lifecycle:** Statuses include `shortlisted`/`accepted` but no admin transition/evaluation UI or services.
4. **Matching is category-only:** No location, capacity, certifications, MOQ, ranking, or invite workflow beyond auto-eligible rows.
5. **README / older inventory / ERD / roadmap lag** behind opportunities + proposals + i18n (PROJECT_STATUS is the reliable board).
6. **Worker** only syncs category catalog — not analysis, matching, or notifications.
7. **Arabic UX hole:** translated page chrome, but server-action `error`/`notice` query strings stay English.

## Critical risks

| Risk | Severity | Evidence |
|---|---|---|
| Continuing to add features only in Next actions deepens Nest migration debt | HIGH | `apps/api` modules vs `apps/web/src/lib/server/*` |
| Calling deterministic analysis “AI” in sales/product would misrepresent the system | CRITICAL (product integrity) | `packages/domain/src/project-analysis.ts` |
| Shipping without evaluation/approval gates enables informal award paths outside the product | HIGH | No scoring/shortlist services |
| Local auth secret / outbox email patterns if copied to shared deploys | HIGH | `.env.example`, `EMAIL_DELIVERY=outbox` |
| Dual documentation sources can overstate readiness | MEDIUM | README “What works today” vs PROJECT_STATUS |

## Most important missing capabilities

1. Proposal evaluation + admin shortlist with audit reasons  
2. Customer-facing recommendations after human approval  
3. Live AI adapter with validated outputs + human approval  
4. Nest marketplace modules (or formal decision to keep Next BFF longer)  
5. Agreements, commissions, invoices, payment webhooks  
6. File/document attachments with access control  
7. Notifications / conversations / negotiations  
8. Richer matching (beyond category)  
9. Production email provider  
10. E2E tests for the verified browser journey  

## Readiness assessment

| Dimension | Score (0–10) | Rationale |
|---|---|---|
| Product completeness | **3.5** | Slice through proposal submit; ~15/23 workflow steps missing |
| Frontend quality | **6.0** | Real forms + i18n + role shells; incomplete journeys |
| Backend completeness | **2.0** | Nest scaffold only; logic in web/DB packages |
| Database architecture | **6.5** | Solid for built slice; many business entities absent |
| AI implementation | **1.5** | Deterministic stub + unused prompt registry |
| Security | **5.0** | Good authz patterns for built features; prod controls incomplete |
| Testing | **5.5** | 31 root + 3 API tests pass; no E2E; thin Nest coverage |
| Maintainability | **6.0** | Clean packages; topology inconsistency is the main drag |
| Scalability | **4.0** | Modular monolith viable; queues underused; Nest unused |
| Production readiness | **2.0** | Explicitly not production-ready; blockers documented |

**Overall readiness:** early **alpha brokerage core** — suitable for continued controlled development and demo of the submit→match→propose path; **not** suitable for real commercial brokerage, AI claims, or production traffic.

## Preserve / fix / rebuild

- **Preserve:** Drizzle + Better Auth; project/opportunity/proposal separation; domain status machines; tenant authorization helpers; honest deterministic labeling; decimal-safe price strings; i18n foundation; PGlite integration tests.
- **Fix:** Documentation drift; complete proposal ops transitions; deepen matching deliberately; migrate or formally accept Next BFF; wire CI claims to current features in README.
- **Rebuild:** Nothing core needs a greenfield rewrite. Do **not** replace Drizzle/Better Auth without proven cause. Nest should be **grown**, not used as a pretext to rewrite working Next handlers overnight.

## Exact next steps (audit recommendation only)

1. Implement deterministic proposal scoring + admin shortlist (already NEXT_TASKS #1).  
2. Add platform permissions + DB transitions for `under_review` → `shortlisted` with reason.  
3. Customer recommendation UI gated on shortlist.  
4. Decide Nest migration order for opportunities/proposals (or ADR update).  
5. Only then: labeled OpenAI adapter behind approval gates.

<!-- END EXECUTIVE_SUMMARY.md -->

---

<!-- BEGIN REPOSITORY_STRUCTURE.md -->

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

<!-- END REPOSITORY_STRUCTURE.md -->

---

<!-- BEGIN FRONTEND_AUDIT.md -->

# Frontend Audit

**App:** `apps/web` (Next.js App Router)  
**Routing:** All pages under `src/app/[locale]/` with `en` | `ar` (`localePrefix: 'always'`).  
**Shells:** `AuthShell` + `SiteHeader`/`SiteFooter` with workspace `area`: marketing | auth | hub | customer | provider | ops.  
**Data path:** Almost entirely **Next server components + server actions → `@blinkera/database`**. Nest API is **not** used by product pages (CONFIRMED: no marketplace `fetch` to `API_PORT`).

## Route inventory

| Route | Role | Purpose | Data source | Status | Evidence |
|---|---|---|---|---|---|
| `/[locale]` | marketing | Landing / doors | session optional via Better Auth | **REAL** | `page.tsx` + Home messages |
| `/[locale]/login` | auth | Sign in | `signInAction` | **REAL** | `auth-actions.ts` |
| `/[locale]/register` | auth | Sign up | `signUpEmail` | **REAL** | |
| `/[locale]/register/check-email` | auth | Verify notice | outbox flag | **REAL** | |
| `/[locale]/account/password` | auth | Reset request | Better Auth | **REAL** | |
| `/[locale]/account/password/reset` | auth | Set new password | token form | **REAL** | |
| `/[locale]/account` | hub | Workspace hub, orgs, invite | `listUserOrganizations`, members | **REAL** | |
| `/[locale]/organizations/new` | hub | Create customer/provider org | `createOrganization` + kind | **REAL** | |
| `/[locale]/organizations/invitations/[id]` | hub | Accept invite | Better Auth | **REAL** | |
| `/[locale]/intake` | customer | RequirementStudio drafts | `/api/requests/drafts` | **PARTIAL** | Deterministic draft builder, not publishing |
| `/[locale]/projects` | customer | List projects | `listProjects` | **REAL** | |
| `/[locale]/projects/new` | customer | Create draft project | `createProjectAction` | **REAL** | |
| `/[locale]/projects/[projectId]` | customer | Detail, analysis, approve | `getProject`, analysis actions | **REAL** | Deterministic analysis |
| `/[locale]/provider` | provider | Company profile | `getProviderProfile`, save/list | **REAL** | Listing ≠ verification |
| `/[locale]/providers` | marketing/verified | Public listed directory | `listListedProviderProfiles` | **REAL** | Not matching |
| `/[locale]/opportunities` | provider | Matched published opps | `listMatchedOpportunitiesForProvider` | **REAL** | |
| `/[locale]/opportunities/[id]` | provider | Brief + proposal draft form | `getMatchedOpportunityForProvider`, `saveProposalDraftAction` | **REAL** | |
| `/[locale]/proposals` | provider | Proposal list | `listProviderProposals` | **REAL** | |
| `/[locale]/proposals/[id]` | provider | Submit/withdraw | proposal actions | **REAL** | No scoring UI |
| `/[locale]/admin` | ops | Prepare opportunity drafts | platform authz | **REAL** | |
| `/[locale]/admin/opportunities` | ops | List | `listOpportunitiesForOps` | **REAL** | |
| `/[locale]/admin/opportunities/[id]` | ops | Publish + matches + proposals view | publish action | **REAL** | No evaluate/shortlist controls |
| `/[locale]/admin/proposals` | ops | All proposals table | `listProposalsForOps` | **PARTIAL** | List-only; no decision actions |
| `/[locale]/dev/email` | hub/dev | Local outbox | email_messages | **REAL** (dev-only) | Not production |

## Missing pages (required by full product workflow)

| Capability | Status |
|---|---|
| Customer recommendations / compare offers | **MISSING** |
| Negotiation / messaging | **MISSING** |
| Agreements / e-sign | **MISSING** |
| Invoices / payments / settlements UI | **MISSING** |
| Disputes / reviews | **MISSING** |
| Admin evaluation / shortlist / override reason | **MISSING** |
| File vault / attachments browser | **MISSING** |
| Notifications center | **MISSING** |
| MFA / security settings beyond password | **MISSING** |

## Role separation

**CONFIRMED:** Nav is area-scoped (`SiteHeader` + `workspace.ts`). Hub forces choosing customer vs provider vs ops. This is a real UX separation, not only CSS.

**Caveat:** Authorization still depends on server checks; UI area alone is not security (correctly handled in DB access layer for built features).

## Forms & actions

| Form | Submits? | Validation |
|---|---|---|
| Login/register/password | Yes | Zod contracts + Better Auth |
| Create org + kind | Yes | contracts |
| Create project | Yes | `projectInputSchema` |
| Analysis accept/reject/approve | Yes | server actions |
| Provider profile | Yes | contracts |
| Proposal draft/submit/withdraw | Yes | `normalizeMoneyAmount` |
| Intake RequirementStudio | Yes → draft API | Zod requirement schema |
| Admin prepare/publish | Yes | platform permission |

Nonfunctional buttons inventing awards/payments: **not found** in audited pages. Copy explicitly denies award on publish/submit.

## Hardcoded / fake data

| Item | Finding |
|---|---|
| Fake dashboard metrics | None observed on audited pages |
| Mock API responses in UI | No marketplace mocks; drafts/projects hit DB |
| Static provider profiles in UI | Directory loads DB listed profiles |
| Prompt registry | Static metadata only; not wired to UI runtime |

## i18n

- Dictionaries: `messages/en.json`, `messages/ar.json` (keys aligned).
- Layout sets `lang` + `dir` (`rtl` for `ar`).
- LanguageSwitcher in header.
- Residual risk: some dynamic/status strings remain English domain enums (`draft`, `submitted`) — acceptable for now; not full Arabic localization of status codes.

## Accessibility / responsive

TECHNICAL INFERENCE: semantic forms/labels present; no dedicated a11y test suite. Responsive CSS exists (`globals.css` + Tailwind). Not VERIFIED via full a11y audit.

## Design system

Tailwind v4 + custom CSS variables; fonts Syne/DM Sans/Noto Sans Arabic. Not a full shadcn component library yet (ADR 0006 incremental).

## Additional findings (post-pass evidence)

| Finding | Severity | Evidence |
|---|---|---|
| Post-submit `?error=` / `?notice=` strings stay English on `/ar/*` | HIGH (i18n) | `FormMessage` renders query text verbatim; server actions emit English (`auth-actions`, `workspace-actions`, `proposal-actions`, `admin-actions`) |
| `/intake` is an orphan route (not in any `workspaceNav`) | MEDIUM | `workspace.ts`; no page links to intake |
| `RequirementStudio` UI copy is English-only | MEDIUM | `RequirementStudio.tsx` |
| `WorkspaceNotice` always uses `area="hub"` | LOW | Denied customer/provider pages show hub chrome |
| Category labels English-only even on `/ar` | LOW | `packages/domain/src/categories.ts` |
| `/dev/email` hardcoded English + raw `<a>` | LOW (dev-only) | `dev/email/page.tsx` |
| Home category ternary is a no-op (`ar` and `en` both use `category.label`) | INFORMATIONAL | `[locale]/page.tsx` |

Source supplement: [Frontend audit explore](dd9e7fa4-4f93-4e22-90b9-a28cc3e5ad9f).

## Quality verdict

Frontend for the **implemented slice** is **REAL**, bilingual on chrome/pages, and role-separated. It is **not** a complete product UI. Largest gaps: post-proposal ops decisions, commercial/customer recommendation surfaces, and **action flash messages still English**.

<!-- END FRONTEND_AUDIT.md -->

---

<!-- BEGIN BACKEND_AUDIT.md -->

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

<!-- END BACKEND_AUDIT.md -->

---

<!-- BEGIN DATABASE_AUDIT.md -->

# Database Audit

**ORM:** Drizzle (ADR 0005)  
**Migrations:** `packages/database/drizzle/0000_*.sql` … `0005_proposals.sql`  
**Engine (local/CI):** PostgreSQL 18; tests also use PGlite.

## Tables present (CONFIRMED from `schema.ts`)

### Identity & tenancy
| Table | Notes |
|---|---|
| `user` | Better Auth |
| `session` | includes active organization |
| `account` | credentials |
| `verification` | email tokens |
| `organization` | includes `kind` customer\|provider\|platform |
| `member` | role owner\|admin\|member |
| `invitation` | org invites |
| `email_messages` | local outbox |

### Catalog & drafts
| Table | Notes |
|---|---|
| `categories` | hierarchical slug/label |
| `draft_sessions` | anonymous hashed tokens |
| `request_drafts` | unpublished intake |
| `request_draft_capabilities` | related rows |
| `request_draft_events` | audit |

### Projects & analysis
| Table | Notes |
|---|---|
| `projects` | org-scoped; status check constraint |
| `project_events` | lifecycle audit |
| `project_analyses` | adapter ∈ {deterministic_dev, openai} |
| `project_analysis_items` | kind/decision checks |

### Opportunities
| Table | Notes |
|---|---|
| `opportunities` | 1:1 unique on `project_id` |
| `opportunity_matches` | provider org + eligibility reason |
| `opportunity_events` | created/published/matched/… |

### Proposals
| Table | Notes |
|---|---|
| `proposals` | unique (opportunity, provider org) |
| `proposal_versions` | versioned commercial fields |
| `proposal_events` | created/revised/submitted/withdrawn/… |

### Providers
| Table | Notes |
|---|---|
| `provider_profiles` | draft\|listed |
| `provider_profile_categories` | M2M categories |
| `provider_profile_capabilities` | free-text capabilities |

## Money representation

`proposal_versions.price_amount` is `varchar` with SQL regex `^[0-9]+(\.[0-9]{2})?$` and app-side `normalizeMoneyAmount`.  
**CONFIRMED:** not floating-point. Good for the slice. Not a full ledger.

Currency: 3-letter uppercase check; default `EGP`.

## Integrity strengths

- FKs with restrict/cascade choices on sensitive parents.
- Check constraints for statuses, adapters, analysis kinds.
- Unique constraints prevent duplicate opportunity per project and duplicate proposal per provider/opportunity.
- Indexes on org/project/opportunity listing paths.

## Missing entities (product workflow)

| Domain entity | Status |
|---|---|
| Customer profiles (beyond org) | NOT_STARTED |
| Provider verification / certifications | NOT_STARTED |
| Project attachments / file store | NOT_STARTED |
| Clarification threads | PARTIAL (analysis items only) |
| Invitation campaigns beyond auto-match | NOT_STARTED (`invited` match status exists unused in UI flow) |
| Proposal evaluations / scores | NOT_STARTED |
| Recommendations to customers | NOT_STARTED |
| Negotiations / conversations | NOT_STARTED |
| Agreements | NOT_STARTED |
| Commissions / fee policies | NOT_STARTED |
| Invoices / payments / refunds / settlements | NOT_STARTED |
| Milestones | NOT_STARTED |
| Notifications | NOT_STARTED |
| Disputes / reviews | NOT_STARTED |
| AI usage / token ledger | NOT_STARTED |
| Soft deletes | Generally absent (hard FKs) |

## Tenant isolation

Queries for projects/proposals/opportunities require membership + org id from **server session**, not client-supplied org id (security.md + access helpers).  

Integration tests cover account isolation patterns (`tests/auth.integration.test.ts`, `tests/database.integration.test.ts`, opportunities/projects integration).

**Residual risk:** IDOR if a future Nest endpoint accepts raw IDs without the same helpers — none exist yet for marketplace.

## Migration health

- Sequential 0000–0005 with meta snapshots.
- No destructive “drop everything” migrations observed in names/list.
- Schema drift: root `drizzle/` folder may confuse operators — treat `packages/database/drizzle` as SoT.

## Schema vs workflow fit

Database **supports** the implemented slice well. It **does not yet support** the full brokerage journey. Status enums on proposals anticipate shortlist/accept before application services exist — forward-looking but incomplete.

## Verdict

Database architecture for the built core: **sound**. Completeness vs full product: **early**. Do not add float money columns; extend with ledger tables when finance starts.

<!-- END DATABASE_AUDIT.md -->

---

<!-- BEGIN AI_AUDIT.md -->

# AI System Audit

## Bottom line

**Blinkera does not currently run a live AI model for marketplace decisions.**  
What exists is a **deterministic development analyzer** plus a **static prompt registry** and a schema enum that *reserves* an `openai` adapter.

Claiming “AI-powered” without labeling the current adapter as non-model would be a product integrity failure. The UI currently discloses this correctly on project analysis.

## Inventory of AI-related artifacts

| Artifact | Path | Role | Status |
|---|---|---|---|
| Deterministic analyzer | `packages/domain/src/project-analysis.ts` → `buildDeterministicProjectAnalysis` | Heuristic completeness, keyword category guess, missing/question/risk items | **IMPLEMENTED** (non-AI) |
| Persistence | `packages/database/src/analysis.ts` | Stores analysis + items; adapter field | **IMPLEMENTED** |
| Adapter enum | `analysisAdapters = ['deterministic_dev','openai']` | Allows future OpenAI | **PARTIAL** (openai unused) |
| Prompt registry | `apps/web/src/lib/prompt-registry.ts` | Static metadata for requirement-draft prompt | **PLACEHOLDER** (no model call) |
| Requirement draft builder | `packages/domain/src/requirements.ts` → `buildRequirementDraft` | Deterministic structuring | **IMPLEMENTED** (non-AI) |
| Env key | `OPENAI_API_KEY=` in `.env.example` | Integration placeholder | **NOT_STARTED** |
| Proposal scoring AI | — | — | **NOT_STARTED** |
| Matching AI | — | Matching is deterministic category rules | **N/A / deterministic** |
| Agent orchestration / tools | — | — | **NOT_STARTED** |
| Token usage ledger | — | — | **NOT_STARTED** |

## Capability matrix

| Capability | Status | Evidence |
|---|---|---|
| 1. Project understanding | MOCKED/PARTIAL | Deterministic field echo + heuristics |
| 2. Requirements extraction | PARTIAL | RequirementStudio + draft schema |
| 3. Missing-information detection | PARTIAL | Missing budget/deadline items |
| 4. Clarification generation | PARTIAL | Question items; no multi-turn agent |
| 5. Project classification | PARTIAL | Token overlap on category labels |
| 6. Project brief generation | PARTIAL | Opportunity public brief builder (deterministic) |
| 7. Provider matching assistance | NOT_STARTED as AI | `evaluateProviderEligibility` only |
| 8. Proposal analysis | NOT_STARTED | |
| 9. Proposal comparison | NOT_STARTED | |
| 10. Risk assessment | PARTIAL | Static risk if no draft attached |
| 11. Negotiation assistance | NOT_STARTED | |
| 12. Operations assistance | NOT_STARTED | |

## Hallucination / inventing facts

Deterministic analyzer **confirms only provided fields** and labels suggestions/questions for human decision (`confirmed` vs `suggested`/`question`/`risk`). Summary string states it is not a live model.  

**Risk if OpenAI is wired without Zod validation + human approval:** inventing suppliers, prices, or awards. Currently mitigated by absence of model calls.

## Tenant isolation of AI context

No cross-tenant model context exists (no model). Future OpenAI calls must scope prompts to the authorizing org’s project only — not implemented.

## Observability / cost / retries

| Concern | Status |
|---|---|
| Prompt versioning in DB | NOT_STARTED (registry is code constant) |
| Structured output validation for LLM | NOT_STARTED |
| Retries/timeouts for providers | NOT_STARTED |
| Cost/token metering | NOT_STARTED |
| Human approval before publish/award | **PRESENT** for analysis items and opportunity publish; award path absent |

## Multi-provider architecture

Adapter string on `project_analyses` is the right seam. No provider SDK abstraction package yet. Do not couple domain rules to OpenAI SDK when adding live AI.

## Verdict

AI score reflects reality: **architecture is AI-ready in naming only**. Runtime intelligence today is **rules + heuristics**. Next honest step: keep deterministic scoring for proposals, then add a labeled model adapter with validated JSON and mandatory human approval — never auto-award.

<!-- END AI_AUDIT.md -->

---

<!-- BEGIN SECURITY_AUDIT.md -->

# Security Audit

**Method:** Static review of authz paths, env templates, draft API, and documented controls. No penetration test. No secret values disclosed.

## Strengths (CONFIRMED)

1. Better Auth HTTP-only session cookies; production rejects sample secret pattern (security.md + auth package).
2. Email verification gate before org creation / org drafts.
3. Organization id for mutations taken from **server session**, not client body.
4. `authorizeOrganizationAction` / `authorizePlatformAction` before marketplace reads/writes.
5. Invitation accept requires verified email match.
6. Draft anonymous sessions: random token cookie; SHA-256 stored; SameSite=Lax; httpOnly.
7. Draft POST body size limit (`maxRequestBytes = 8192`) and per-session create rate (~20 / 10 minutes) in drafts route.
8. Zod validation on untrusted inputs (contracts).
9. Proposal prices constrained by regex (injection of non-numeric amounts rejected).
10. `/dev/email` gated to non-production + flag.
11. Compose binds Postgres/Redis to loopback.

## Findings

| ID | Severity | Finding | Evidence | Verification |
|---|---|---|---|---|
| SEC-01 | HIGH | No production email provider — verification/reset links may sit in DB outbox | `EMAIL_DELIVERY`, `email_messages` | Config review |
| SEC-02 | HIGH | Nest marketplace APIs absent; risk is future endpoints skipping access helpers | `apps/api` module list | Design review |
| SEC-03 | MEDIUM | Better Auth rate limit in-memory (per process), not distributed | security.md | Code/config |
| SEC-04 | MEDIUM | No MFA | auth surfaces | Feature absence |
| SEC-05 | MEDIUM | No file upload pipeline → no malware/type checks yet, but also no upload attack surface | schema lacks files | Absence |
| SEC-06 | MEDIUM | Proposal admin can list submissions but cannot formally shortlist in-app — offline awarding bypass risk | admin proposals UI list-only | Workflow review |
| SEC-07 | LOW | Domain status strings exposed in UI without localization — not a security issue | frontend | n/a |
| SEC-08 | LOW | OpenAPI/Swagger on API may expand attack surface when more endpoints land | Nest swagger usage on me/health | Config |
| SEC-09 | INFORMATIONAL | `.env.example` documents `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`, empty `OPENAI_API_KEY` | `.env.example` | Names only |
| SEC-10 | INFORMATIONAL | CI runs `pnpm audit --audit-level=high` | `.github/workflows/ci.yml` | Process |
| SEC-11 | MEDIUM | XSS: React escaping default; rich HTML not used heavily — residual risk if future markdown/HTML briefs rendered unsafely | publicBrief as text | Code review |
| SEC-12 | LOW | CSRF: Better Auth origin checks; Server Actions rely on Next’s built-in protections — UNVERIFIED full matrix | framework defaults | Framework docs + spot check |

## Multi-tenancy / IDOR

For implemented project/opportunity/proposal paths, reads are scoped by membership and match rows.  
**Not verified:** exhaustive IDOR fuzzing of every UUID. Integration tests provide partial assurance.

Cross-org access via guessing UUID: should return not_found/forbidden via `getProject` / `getMatchedOpportunityForProvider` patterns — CONFIRMED pattern exists; exhaustive proof UNVERIFIED.

## Privilege escalation

Platform ops require `organization.kind = 'platform'` membership. Seed script creates demo platform org — treat seed credentials as local-only.

Members cannot `provider:manage` (list profile) — role matrix enforces.

## Secrets management

No vault integration. Local `.env` expected. Do not commit real secrets (gitignore assumed; not re-audited byte-by-byte).

## Headers / CORS / SSRF

- Security headers suite: not comprehensively configured in Next (TECHNICAL INFERENCE / UNVERIFIED full header set).
- SSRF: no outbound URL-fetch features found in marketplace path.
- Webhook verification: N/A (no payment webhooks).

## Classification note

No CRITICAL remote RCE/SQLi confirmed. Highest practical risks today are **operational** (email/outbox, secret hygiene) and **process** (awarding outside system; future Nest footguns).

## Recommendations (audit only)

1. Keep using shared `authorize*` helpers for any new Nest modules.  
2. Add `proposal:evaluate` platform permission before shortlist APIs.  
3. Integrate real email before any shared environment.  
4. Add distributed rate limits when scaling beyond one Node process.  
5. Never log verification tokens or proposal commercial data verbosely in production.

<!-- END SECURITY_AUDIT.md -->

---

<!-- BEGIN TESTING_AUDIT.md -->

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

<!-- END TESTING_AUDIT.md -->

---

<!-- BEGIN ARCHITECTURE_REVIEW.md -->

# Architecture Review

## Target vs actual

| Concern | Target (ADRs / SYSTEM_DESIGN) | Actual |
|---|---|---|
| Web | Next.js | Next.js + next-intl — **matches** |
| API | NestJS domain modules | Nest health/me only — **gap** |
| Worker | Nest worker / BullMQ jobs | `packages/worker` category sync only — **narrow** |
| ORM | Drizzle retained | Drizzle — **matches** |
| Auth | Better Auth + org kinds | Better Auth + kinds — **matches** |
| Aggregates | project ≠ opportunity ≠ proposal | Enforced in schema/UI — **matches** |
| AI | Versioned prompts, validated outputs | Deterministic only — **gap** |

## What works architecturally

1. **Modular monolith packages** with correct dependency direction (UI → contracts/domain/database).  
2. **Aggregate separation** prevents overloading project status into marketplace distribution.  
3. **Authorization helpers** centralized — good seam for Nest migration.  
4. **Honest adapters** (`deterministic_dev`) prevent silent fake-AI.  
5. **Event tables** on projects/opportunities/proposals support auditability later.  
6. **i18n at routing layer** rather than string hacks.

## Weaknesses

1. **Two backends in policy, one in practice.** ADR 0004 says Nest; product runs on Next actions. Continuing feature velocity in Next without a migration plan increases rewrite cost.  
2. **Database package as service layer** is fine short-term; long-term domain services should sit behind a clear application API (Nest or explicit BFF modules).  
3. **Matching policy too thin** for a “managed brokerage” brand — category-only eligibility.  
4. **Proposal state machine ahead of application services** (shortlisted/accepted unused).  
5. **Worker underused** — analysis/publish could be async later; today synchronous request path only.  
6. **Documentation fan-out** (README, inventory, status, roadmaps) with uneven freshness.

## Microservices?

**Not recommended now.** A modular monolith (Next BFF **or** Nest API + web) is appropriate. Splitting services before Nest owns domains would multiply failure modes.

## Recommended architecture (preserve + evolve)

```
[Browser]
   │
   ▼
[Next.js UI + BFF] ── temporary home of actions
   │
   ▼
[Application services]  ← extract/migrate into Nest modules incrementally
   │
   ├── @blinkera/domain (pure)
   ├── @blinkera/contracts (Zod)
   └── @blinkera/database (Drizzle)
   │
   ▼
[Postgres]     [Redis/BullMQ for async]     [Email provider]     [AI provider adapter]
```

Migration rule (CONFIRMED as best practice for this repo): **preserve verified Next slices; migrate one aggregate at a time** (opportunities → proposals → projects), with contract tests.

## Preserve

- Drizzle, Better Auth, domain packages, aggregate model, decimal-safe money strings, platform org kind, i18n routing, PGlite tests, CI shape.

## Fix

- Nest vs Next execution gap (ADR progress notes).  
- Proposal evaluation application layer.  
- README/inventory drift.  
- Matching richness when product requires it.

## Rebuild

- Nothing foundational. Do not replace auth/ORM for fashion. Do not rebuild UI from scratch — extend shells.

## Scalability outlook

Adequate for early multi-tenant alpha on a single region Postgres. Horizontal web scaling needs sticky/distributed session awareness and distributed rate limits. AI/cost controls must exist before enabling OpenAI in production.

<!-- END ARCHITECTURE_REVIEW.md -->

---

<!-- BEGIN FEATURE_COMPLETENESS_MATRIX.md -->

# Feature Completeness Matrix

Status vocabulary: NOT_STARTED | PLACEHOLDER | MOCKED | PARTIAL | IMPLEMENTED | TESTED | VERIFIED | BLOCKED

| Feature | Role | Frontend | Backend | Database | Integration | Testing | Overall | Evidence | Missing work |
|---|---|---|---|---|---|---|---|---|---|
| Register / login / logout | all | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Better Auth | TESTED (integration) | **VERIFIED** | auth-actions, auth tests | MFA, social login |
| Email verification | all | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Outbox only | PARTIAL | **PARTIAL** | EMAIL_DELIVERY=outbox | Real SMTP/provider |
| Password reset | all | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Outbox | PARTIAL | **PARTIAL** | | Real email |
| Create org + kind | customer/provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Better Auth | PARTIAL | **IMPLEMENTED** | organizations/new | Platform org self-serve blocked (by design) |
| Invites / membership | org admin | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Better Auth | PARTIAL | **IMPLEMENTED** | | Richer RBAC families |
| Workspace hub / role shells | all | IMPLEMENTED | n/a | n/a | — | — | **IMPLEMENTED** | AuthShell areas | — |
| Request intake drafts | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Next route | TESTED | **IMPLEMENTED** | drafts API, requirement-engine tests | Attachments |
| Private projects CRUD | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Server actions | TESTED | **VERIFIED** | projects tests + browser log | — |
| Deterministic analysis | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Domain fn | TESTED | **VERIFIED** | project-analysis.ts | Live AI |
| Analysis item decisions / approve | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Actions | PARTIAL | **VERIFIED** | browser log | — |
| Live AI analysis | customer/ops | NOT_STARTED | NOT_STARTED | PARTIAL (enum) | BLOCKED (no key/impl) | NOT_STARTED | **NOT_STARTED** | openai unused | Adapter + validation |
| Provider profile list/unlist | provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Actions | PARTIAL | **IMPLEMENTED** | provider pages | Verification KYC |
| Provider directory | verified users | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | DB list | PARTIAL | **IMPLEMENTED** | /providers | Search/filters |
| Ops prepare opportunity | ops | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | admin-actions | TESTED | **VERIFIED** | opportunities tests + browser | Edit brief UI depth |
| Publish + category match | ops | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | publishOpportunity | TESTED | **VERIFIED** | evaluateProviderEligibility | Location/capacity/certs |
| Provider see matched opps | provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Queries | TESTED | **VERIFIED** | | Invite workflow |
| Proposal draft/submit/withdraw | provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | proposal-actions | PARTIAL | **VERIFIED** | browser log | Docs upload, revise UX |
| Admin list proposals | ops | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | listProposalsForOps | PARTIAL | **PARTIAL** | list UI only | Decisions |
| Proposal scoring | ops | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | NOT_STARTED | **NOT_STARTED** | NEXT_TASKS | Deterministic weights |
| Shortlist + override reason | ops | NOT_STARTED | NOT_STARTED | PARTIAL (status enum) | — | NOT_STARTED | **NOT_STARTED** | statuses exist | Services + UI + perms |
| Customer recommendations | customer | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Gate on shortlist |
| Negotiation / messaging | both | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| Agreements | both/ops | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Disclosures |
| Commissions / fees | ops/finance | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Policy engine |
| Payments / Paymob | finance | NOT_STARTED | NOT_STARTED | NOT_STARTED | BLOCKED | — | **BLOCKED** | docs blockers | Provider + legal |
| Invoices / refunds / settlements | finance | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Ledger |
| Milestones / execution | both | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| Disputes / reviews | both/ops | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| Notifications | all | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| File attachments | all | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Storage + ACL |
| Nest domain APIs | system | PLACEHOLDER | PARTIAL | n/a | — | health/me only | **PARTIAL** | AppModule | Migrate aggregates |
| BullMQ product jobs | system | n/a | PARTIAL | n/a | Redis | worker smoke in CI | **PARTIAL** | category sync only | Analysis/notify jobs |
| i18n AR/EN | all | IMPLEMENTED | n/a | n/a | next-intl | typecheck | **IMPLEMENTED** | messages + browser | Server message i18n |
| Category catalog sync | system | n/a | IMPLEMENTED | IMPLEMENTED | Worker | CI smoke | **IMPLEMENTED** | worker queue | — |

## Workflow coverage vs product narrative (23 steps)

| Steps 1–8 (submit→approve analysis→ops review) | Largely **IMPLEMENTED/VERIFIED** (ops review = prepare opportunity) |
| Steps 9–13 (opportunity→match→propose) | **VERIFIED** for category match + propose |
| Steps 14–18 (evaluate→recommend→select) | **NOT_STARTED** |
| Steps 19–23 (agree→pay→execute→dispute) | **NOT_STARTED / BLOCKED** |

<!-- END FEATURE_COMPLETENESS_MATRIX.md -->

---

<!-- BEGIN ISSUES_AND_TECHNICAL_DEBT.md -->

# Issues & Technical Debt

Severity: CRITICAL | HIGH | MEDIUM | LOW | INFORMATIONAL

| ID | Description | Severity | Affected | Evidence | Business impact | Technical impact | Recommended solution | Dependencies |
|---|---|---|---|---|---|---|---|---|
| TD-01 | Nest API does not own marketplace domains | HIGH | `apps/api`, web server actions | AppModule only health/me | Cannot scale API clients / mobile cleanly | Dual backend confusion | Incremental Nest modules + contract tests; keep Next until cutover | ADR 0004 |
| TD-02 | Live AI absent while product branded AI-assisted | CRITICAL (integrity) | analysis, prompt-registry, env | deterministic_dev only | Mis-selling risk | Fake capability pressure | Keep labels honest; add openai adapter later with Zod + approval | Credentials, eval harness |
| TD-03 | Proposal shortlist/accept statuses unused | HIGH | proposals schema/domain, admin UI | No admin transition actions | Offline awards break audit trail | Dead enum paths | Implement evaluate/shortlist services + UI | Platform permissions |
| TD-04 | Matching = listed + category only | HIGH | `evaluateProviderEligibility` | opportunities.ts domain | Poor brokerage quality | False confidence in “distribution” | Add deterministic filters (geo, capacity) before AI rank | Provider profile fields |
| TD-05 | No customer recommendation surface | HIGH | frontend/backend/db | Missing routes/tables | Core value prop incomplete | — | Build after shortlist | TD-03 |
| TD-06 | No commercial/finance subsystem | HIGH | entire stack | No tables | No revenue capture in-product | — | Fee policy + ledger design after accept flow | Legal/Paymob |
| TD-07 | Production email not integrated | HIGH | auth email | outbox mode | Users cannot verify in real envs | Security/process | Provider adapter; keep outbox for local | SMTP/API vendor |
| TD-08 | README / inventory lag behind opportunities, proposals, i18n | MEDIUM | `README.md`, PROJECT_FULL_INVENTORY | Text vs PROJECT_STATUS | Onboarding confusion | Wasted audit time | Update docs to match VERIFIED slice | None |
| TD-09 | Worker only syncs categories | MEDIUM | `packages/worker` | queue.ts | Async workflows unavailable | Sync request latency later | Add jobs when needed (notify, analysis) | Redis |
| TD-10 | Prompt registry dead code path | LOW | `prompt-registry.ts` | unused by runtime | Suggests AI exists | Noise | Wire or document as future-only | AI adapter |
| TD-11 | Root `drizzle/` vs package migrations | LOW | `/drizzle`, `packages/database/drizzle` | dual trees | Wrong migrate path risk | Operator error | Document SoT; archive root if unused | Verify references |
| TD-12 | No automated E2E for verified journey | MEDIUM | tests/, CI | manual log only | Regressions possible | CI false confidence | Playwright happy path | Stable seed users |
| TD-13 | Platform permissions lack proposal evaluate | MEDIUM | authorization.ts | platformPermissions list | Cannot encode ops RBAC for scoring | — | Extend platform permission set | TD-03 |
| TD-14 | File/document attachments missing | MEDIUM | schema, UI | no tables | Weak RFQ quality | — | Object storage + ACL | Security review |
| TD-15 | In-memory Better Auth rate limits | MEDIUM | auth config | security.md | Weak under multi-instance | Abuse | Redis-backed limiter | Infra |
| TD-16 | Analysis summary may leak into public brief | MEDIUM | `buildOpportunityPublicBrief` | includes analysisSummary | Over-disclosure to providers | Privacy | Sanitize/exclude internal notes | Product policy |
| TD-17 | Category inference by English token overlap | LOW | project-analysis.ts | inferCategorySlug | Weak AR categorization | Bad suggestions | Improve taxonomy / bilingual tokens | i18n |
| TD-18 | No Nest/OpenAPI for proposals — clients must use cookies/actions | INFORMATIONAL | architecture | — | Partner integration hard | — | Nest REST later | TD-01 |
| TD-19 | Docker Compose historically unverified in some envs | MEDIUM | docker-compose, progress blockers | PROJECT_STATUS | Onboarding friction | — | Document local Postgres :5433 alternative | Ops |
| TD-20 | i18n not pushed to remote (if local-only) | INFORMATIONAL | git | prior session notes | Team sync risk | — | Commit/push when requested | User action |
| TD-21 | Server action flash messages not localized | HIGH | `FormMessage`, `*-actions.ts` | English `redirectWithMessage` strings on `/ar` | Arabic UX broken after submit | Dual language debt | Message catalogs for notices + keyed redirects | i18n |
| TD-22 | `/intake` orphaned from nav | MEDIUM | `workspace.ts`, intake page | No nav entry | Feature undiscoverable | Dead product path | Add customer nav link or merge into projects | Product decision |
| TD-23 | Architecture/progress docs contradict PROJECT_STATUS | MEDIUM | REQUIREMENTS_CHECKLIST, IMPLEMENTATION_ROADMAP, ERD, DOMAIN_MODEL, SYSTEM_DESIGN | Mark opportunities/analysis as missing while migrations 0003–0005 exist | False planning | Audit noise | Refresh those docs from PROJECT_STATUS | None |
| TD-24 | `OPENAI_API_KEY` in `.env.example` but not parsed in `@blinkera/config` | LOW | `.env.example`, `packages/config/src/env.ts` | Key unused | Confusion | Dead config | Parse only when adapter lands | AI phase |

## Debt themes

1. **Capability honesty** (AI, matching richness, finance claims)  
2. **Topology migration** (Next → Nest)  
3. **Workflow completion** (evaluate → recommend → agree → pay)  
4. **Operational readiness** (email, secrets, E2E, Docker)

<!-- END ISSUES_AND_TECHNICAL_DEBT.md -->

---

<!-- BEGIN RECOMMENDED_ROADMAP.md -->

# Recommended Implementation Roadmap (Audit-Derived)

Priorities weight: business value × dependency order × security/integrity × risk.

**Do not treat this as authorization to start coding in the audit session.** It is the ordered plan after the audit.

## Phase A — Close the brokerage decision loop (now)

1. **Deterministic proposal scoring**  
   - Category-configurable weights in domain  
   - Persist scores + explanation fields  
   - Tests for scoring purity and tenant isolation  

2. **Admin shortlist with override reason**  
   - Platform permissions: evaluate/shortlist  
   - Transitions: submitted → under_review → shortlisted/rejected  
   - Audit events  

3. **Customer recommendation UI (read-only until accept)**  
   - Show only shortlisted proposals  
   - Explicit Blinkera intermediary disclosure  

4. **Automated E2E** of existing verified path + new shortlist path  

*Exit criterion:* Demo can go submit→match→propose→score→shortlist→customer view without offline spreadsheets.

## Phase B — Integrity & operations hardening

1. Production email provider (replace outbox for shared envs)  
2. Sanitize opportunity public briefs (no internal analysis leakage)  
3. Expand provider profile fields needed for richer **deterministic** matching (geo/service area already partial)  
4. Document README/inventory to match reality  
5. Decide and record Nest migration schedule (or temporary BFF ADR amendment)

## Phase C — Nest migration of proven aggregates

Order: Opportunities → Proposals → Projects/Analysis → Providers  
Rules: contract tests; feature flags; keep Next actions until parity.

## Phase D — Labeled AI assistance

1. OpenAI (or other) adapter behind `adapter='openai'`  
2. Zod-validate outputs; store prompt version + raw/parsed  
3. Never auto-publish, auto-shortlist, or auto-award  
4. Token/cost logging table  
5. Evaluation harness comparing deterministic vs model notes

## Phase E — Commercial layer

1. Agreement artifact + party disclosure  
2. Commission/fee policy engine (decimal-safe ledger)  
3. Invoice records  
4. Payment provider sandbox (Paymob or chosen) with idempotent webhooks — only with legal/contract readiness  
5. Explicitly **no escrow claims** without licensed arrangements (AGENTS.md)

## Phase F — Collaboration & execution

1. Messaging/negotiation threads  
2. File vault with ACL  
3. Milestones  
4. Disputes/reviews  
5. Notifications (email/in-app) via worker queues  

## Explicit non-goals near-term

- Microservices split  
- Replacing Drizzle or Better Auth  
- Full UI redesign for its own sake  
- Marketing “AI marketplace” claims beyond deterministic+human process  

## Suggested sequencing diagram

```
A1 scoring → A2 shortlist → A3 customer recs → A4 E2E
        ↘ B email/docs/sanitize
C Nest migrate in parallel after A2 stable
D AI only after C or behind isolated adapter with approval
E finance after accept path exists
F collab/execution last
```

<!-- END RECOMMENDED_ROADMAP.md -->

---
