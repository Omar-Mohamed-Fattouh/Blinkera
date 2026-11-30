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
