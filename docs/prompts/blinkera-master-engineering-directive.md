# BLINKERA — MASTER PRODUCT, SYSTEM DESIGN & ENGINEERING DIRECTIVE

**Version:** 2026-11-30 (managed B2B brokerage)  
**Supersedes:** [v1 marketplace-slice directive](./blinkera-master-engineering-directive.v1-marketplace-slice.md)  
**Stack deviations:** Documented in ADRs 0004–0008 (NestJS target, Drizzle retained, Better Auth retained, Tailwind incremental, project/opportunity separation)

This file is the product and engineering authority for Blinkera. Agents must not claim completion without implementation and verification. Prefer vertical slices; never decorative-only pages; never fake AI or fake payments.

---

## 1. Product identity

Blinkera is an **AI-powered managed B2B marketplace and business brokerage**. Customers describe projects; AI helps structure requirements; Blinkera distributes opportunities to eligible providers; providers propose; AI assists evaluation; Blinkera staff approve shortlists and recommendations; agreements and commissions are recorded.

Blinkera is the **intermediary**, not automatically the manufacturer or executor. Contracting relationships must be disclosed and configurable. AI does not independently execute commercial transactions.

Supported categories span manufacturing, materials, logistics, construction, engineering, software, marketing, professional services, and extensible custom categories—never a single-industry hardcode.

## 2. Primary workflow (stages 1–10)

1. Customer registration (individuals and organizations; multiple projects)  
2. Project submission (structured + NL; drafts; attachments; rich commercial/technical fields)  
3. AI analysis (extract, classify, missing/conflict/risk, clarifications, briefs; separate confirmed vs suggested; customer approval required)  
4. Internal opportunity preparation (admin edit, eligibility, deadlines; **no publish without authorization**)  
5. Provider distribution (auto/manual/private/public; sanitized briefs)  
6. Provider proposals (price, scope, MOQ, delivery, terms, revisions, history, withdrawal rules)  
7. Evaluation (configurable weighted deterministic scores + AI qualitative analysis; **human approval for shortlist/award**)  
8. Customer recommendation (compare approved options; identity disclosure per policy)  
9. Agreement & transaction (fees, obligations, milestones, party records)  
10. Execution & completion (progress, disputes, reviews, commission reconciliation; auditable)

## 3. Roles

Customer, provider, and internal Blinkera role families with RBAC, org membership, invitations, and resource-level server authorization. Never trust frontend roles. See `docs/architecture/RBAC_MATRIX.md`.

## 4. Architecture & stack (directive intent)

- **Web:** Next.js App Router, React, strict TS, Tailwind, shadcn/ui, Radix, RHF, Zod, TanStack Query as needed  
- **API:** NestJS, REST, OpenAPI, guards, DTO validation (target `apps/api`)  
- **Data:** PostgreSQL; directive names Prisma — **this repo retains Drizzle** (ADR 0005)  
- **Jobs:** Redis + BullMQ worker app  
- **AI:** Vercel AI SDK / OpenAI via abstraction; prompt registry; structured outputs  
- **Storage:** S3-compatible private uploads  
- **Auth:** Secure sessions compatible with web + API — **Better Auth retained** (ADR 0007)  

## 5. Monorepo

`apps/web`, `apps/api`, `apps/worker`, shared `packages/*`, `infrastructure/*`, `docs/*`. Explicit boundaries; no circular deps.

## 6–7. Domain modules & payments

Implement the module list in the product directive (identity through AI monitoring). Payments: configurable commissions/fees; decimal-safe math; Mode A direct settlement and Mode B licensed marketplace processing; Paymob as candidate adapter; no fake escrow claims; sandbox until approved.

## 8. AI system

Centralized prompts, context isolation, evaluation, safety (no unauthorized publish/award/pay). Missing credentials → explicit failure, not fabricated success.

## 9–12. Data, UI, UX, state machines

Normalized relational schema (see ERD). Complete customer, provider, and admin interfaces. Premium monochrome enterprise UX; EN/AR readiness; WCAG 2.2 AA target. Explicit state machines for projects, proposals, payments, commissions.

## 13–16. Security, testing, demo data, devops

Server authz, tenant isolation, webhook verification, audit logs, upload security. Vitest + integration + Playwright E2E for critical journeys. DEMO-marked seeds. Docker Compose, CI, observability.

## 17. Phased execution

0 Inspection → 1 Architecture docs → 2 Infra (NestJS/worker/packages) → 3 Identity expansion → 4 Customer/provider → 5 Projects → 6 AI → 7 Opportunities → 8 Proposals → 9 Evaluation → 10 Payments → 11 Execution → 12 Admin → 13 Hardening  

## 18–20. Autonomy, progress, definition of done

Continue non-blocking work; ask only for credentials/legal/irreversible decisions. Maintain PROJECT_STATUS, IMPLEMENTATION_LOG, NEXT_TASKS and architecture docs. Done means verified journeys across web/api/worker, real AI integration where claimed, sandbox payments verified, audits, and production evidence—not file presence alone.

## 21. First action

Phase 0 inspection and Phase 1 architecture are recorded under `docs/progress/` and `docs/architecture/`. Implementation continues at Phase 2 per `NEXT_TASKS.md`.
