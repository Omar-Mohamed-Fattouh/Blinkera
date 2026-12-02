# BLINKERA MASTER EXECUTION

Persistent source of truth for architecture and implementation. Update after every verified cycle. Do not create competing roadmaps.

**Updated:** 2026-12-02  
**Branch:** `exec/master-product-ai-discovery`  
**Audit:** [BLINKERA_CURRENT_STATE_AUDIT.md](BLINKERA_CURRENT_STATE_AUDIT.md)  
**Design:** [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) · [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)  
**Vision:** [docs/product/BLINKERA_PRODUCT_VISION.md](docs/product/BLINKERA_PRODUCT_VISION.md) · [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md)  
**Traceability:** [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md) · [ROUTE_INVENTORY.md](ROUTE_INVENTORY.md) · [FEATURE_MATRIX.md](FEATURE_MATRIX.md)  
**Quality:** [QUALITY_REPORT.md](QUALITY_REPORT.md) · [QA_AUDIT_REPORT.md](QA_AUDIT_REPORT.md) · [BLINKERA_IMPROVEMENT_BACKLOG.md](BLINKERA_IMPROVEMENT_BACKLOG.md)  
**Provider Ecosystem ADR:** [docs/architecture/adr/0011-provider-ecosystem-2.md](docs/architecture/adr/0011-provider-ecosystem-2.md)  
**AI Intelligence Engine ADR:** [docs/architecture/adr/0012-ai-intelligence-engine-2.md](docs/architecture/adr/0012-ai-intelligence-engine-2.md)

---

## Product definition

Blinkera turns a customer’s plain-language goal into executable sourcing: AI discovers multi-category **requirements**, Operations reviews, each approved need becomes its own **opportunity**, providers propose, AI evaluates **per opportunity**, humans shortlist, commercial records and commissions follow.

**Promise:** From customer problem/goal → complete business solution via the right providers (factories, workshops, suppliers, logistics, software, agencies, professional services — not freelancers-only).

**Not:** product-only marketplace, supplier directory, Upwork clone, or decorative chatbot.

## Business model

Configurable commission policies. Initial hypothesis (not hardcoded forever):

- Standard Buyer success fee: **0%**
- Default Provider success commission: **5%**
- Optional Buyer managed-service fee: **1–2%**

Commission on agreed transaction basis only. No payment/escrow claims without a real provider.

## Architectural principles

- Modular monolith: `frontend/`, `backend/`, `ai/`, `database/` + `packages/*`
- Frontend → Backend → (AI, Database) — interim Next BFF still talks to database for marketplace slices
- Strict TypeScript; server-side authz and tenant isolation
- Decimal-safe money; versioned commercial records
- AI advisory only; humans publish and award
- Never fabricate AI, payments, providers, verification, reviews, or metrics
- Synthetic datasets only in isolated non-production environments with backups + explicit confirm

## Provider ecosystem audit snapshot (2026-12-02)

### Works today (preserve)

- Org `kind=provider` + `provider_profiles` (`draft`/`listed`)
- Flat leaf categories + capabilities; exact-slug opportunity matching + Softa late-list sync
- `/provider` editor, `/providers` signed-in directory
- Proposals, evaluations, shortlist → buyer recommendations + notification
- Listing ≠ verification (ADR 0003)

### Gaps vs Provider Ecosystem 2.0

| Area | Status after this cycle |
|---|---|
| Managed provider types | **Done** — `provider_types` + profile FK + onboarding |
| Verification levels | **Done** — submit + ops accept/reject (`/admin/verification`) |
| Hierarchical taxonomy | **Done** — parent groups + leaf parents; match still leaf-only |
| Progressive onboarding wizard | **Done** — `/provider/onboarding` save/resume + type fields |
| Portfolio / work history / reviews | **Partial** — portfolio + verified work history on record + gated reviews |
| AI opportunity discovery for providers | **Done** — deterministic labeled `/provider/recommendations` |
| CEO Intelligence Center | **Done** — `/blinkera-ceo` funnel ratios, status mix, recorded ledger commissions (no GMV/forecast) |
| Admin vs CEO split | **Done** — Ops `admin` writes `/admin`; CEO `member` read-only intelligence |
| Synthetic 1k buyers / 10k proposals | Not started (safety rules documented) |

## Implementation phases

Status vocabulary: `NOT STARTED` | `IN PROGRESS` | `BLOCKED` | `COMPLETED` | `VERIFIED`

### Foundation (prior work) — largely `VERIFIED` / partial
### QA Stabilize + Trust & AI + Security — `COMPLETED` (see backlog DONE items)

### PROVIDER ECOSYSTEM 2.0

| Phase | Outcome | Status |
|---|---|---|
| PE-1 | Audit + domain foundations (types, verification fields, taxonomy parents, ADR 0011) | **COMPLETED** |
| PE-2 | Progressive onboarding wizard (identity → type → services → … save/resume) | **COMPLETED** |
| PE-3 | Public/rich profile + portfolio + work history stubs | **COMPLETED** (reviews still open) |
| PE-4 | Ratings, verification documents workflow | **COMPLETED** (docs + gated reviews; deeper review UX later) |
| PE-5 | Provider workspace modules (overview, analytics nav) | **COMPLETED** (overview + nav; deep analytics later) |
| PE-6 | AI opportunity recommendations for providers | **COMPLETED** (deterministic_dev adapter) |
| PE-7 | Proposal assistant + matching quality signals | **COMPLETED** (checklist signals on proposal detail) |
| PE-8 | Safe synthetic marketplace dataset (isolated env only) | `COMPLETED` (`db:seed-synthetic-pe8`, requires `BLINKERA_ALLOW_SYNTHETIC_SEED=1`) |
| PE-9 | CEO Intelligence Center (`/blinkera-ceo` + CEO permissions) | **COMPLETED** (`commerce:read`; funnel/status/ledger; Admin≠CEO seats) |
| PE-10 | Testing, load tests, RTL, docs | `IN PROGRESS` |

## AI Intelligence Engine 2.0

| Phase | Outcome | Status |
|---|---|---|
| AI-1 | Audit existing AI (analysis / NLP / deterministic surfaces) | **COMPLETED** — ADR 0012 |
| AI-2 | Foundation: prompt registry, orchestrator, usage wiring | **COMPLETED** |
| AI-3 | Business Discovery turns + completeness stages | **COMPLETED** (first slice) |
| AI-4 | Business Blueprint versions + requirement suggestions | **COMPLETED** (OpenAI path + deterministic fallback) |
| AI-5 | Requirement intelligence beyond analysis packs | **COMPLETED** (blueprint→requirements + dependency graph) |
| AI-6 | Research / multimodal / embeddings matching | `COMPLETED` (catalog research, text extract, hybrid embedding match, AI jobs queue) |
| AI-7 | Generative proposal evaluation | **COMPLETED** (OpenAI optional; adapter check widened) |
| AI-8 | Ops / Provider / Buyer copilots | `COMPLETED` (ops review + buyer assist + provider proposal draft + feedback) |
| AI-9 | Generative CEO insights | `COMPLETED` (interpretive insights on live counts only; no GMV invention) |
| AI-10 | Golden evaluation platform | **VERIFIED** (`eval:golden` 8/8 + vitest) |

### AI audit snapshot (2026-12-02)

| Capability | Reality |
|---|---|
| Project analysis | REAL adapters: deterministic_dev / optional OpenAI / optional Python NLP |
| Provider matching | HARD eligibility + soft signals + labeled embedding hybrid |
| Proposal scoring/ranking | DETERMINISTIC (+ optional OpenAI eval) |
| Provider “AI” recommendations | Hybrid labeled rankings + feedback |
| Proposal assistant | AI draft for human edit (deterministic/OpenAI) |
| CEO center | SQL counts + funnel/status/ledger + insights (no invented GMV) |
| Admin vs CEO | Ops Admin (`ops@`) writes marketplace; CEO (`ceo@`) intelligence only |
| Discovery→Blueprint | `/discover` + research notes + document extract + memory |

## CFM — Communication, Financial & Transaction Management

**ADR:** [docs/architecture/adr/0013-cfm-communication-finance.md](docs/architecture/adr/0013-cfm-communication-finance.md)

| Phase | Outcome | Status |
|---|---|---|
| CFM-1 | Audit + ADR + this program entry | **COMPLETED** |
| CFM-2 | Unified conversations + negotiation bridge | **COMPLETED** (migration `0026`) |
| CFM-3 | Support tickets + Support Center + Ops inbox | **COMPLETED** |
| CFM-4 | Controlled buyer–provider chat unlock | **COMPLETED** |
| CFM-5 | Progressive commission engine + overrides | **COMPLETED** |
| CFM-6 | Commerce transactions + milestones | **COMPLETED** |
| CFM-7 | PaymentProviderPort + sandbox webhooks | **COMPLETED** (sandbox only; Paymob not_configured) |
| CFM-8 | Ledger extensions + payouts + finance desk | **COMPLETED** |
| CFM-9 | Profiles / work history polish | **COMPLETED** (reuse provider history; account finance hub) |
| CFM-10 | Disputes + review depth | **COMPLETED** (disputes workflow; reviews unchanged) |
| CFM-11 | Finance + CEO dashboard wiring | **COMPLETED** (GMV vs earned vs collected) |
| CFM-12 | Hardening + GitHub push | **COMPLETED** |
| CFM-13 | Gap closure vs full prompt (attachments ACL, filters, disputes UI, profiles, refunds, audit events, i18n AR, IDOR tests, migration `0027`) | **COMPLETED** |
| CFM-14 | Residual prompt closure (download route, fee terms, prefs, reconciliation, payment methods, override workflow, unlock policy UI, SLA upsert, CEO GMV/collected, deep links, migration `0028`) | **COMPLETED** |
| CFM-15 | Ops depth: ticket assignment fields, reconciliation resolve, commercial audit page, unlock checklist, AR/EN CFM copy, Vercel rootDirectory fix (`frontend`) | **COMPLETED** |
| CFM-16 | Progressive commission tier/version editor (parse/validate schedules, finance create form, immutable version page `/finance/policies/[id]`, EN/AR flash) | **COMPLETED** |

**Reuse:** negotiation threads, notifications, clarifications, flat commission/ledger, agreements, work history/reviews, CEO ledger reads, Admin≠CEO seats.  
**Gaps closed by CFM:** unified inbox, tickets/SLA, unlock policy, progressive tiers + authoring UI, transactions/milestones, sandbox payments, payouts, support/finance roles, buyer profiles, disputes detail, ops filters, commercial audit events, multi-dimension reviews, AR CFM strings.

## Continuous Improvement Program (CIP)

Status vocabulary for CIP: `NOT_STARTED` | `IN_PROGRESS` | `BLOCKED` | `COMPLETED` | `VERIFIED`

| Phase | Outcome | Status |
|---|---|---|
| CIP-0 | Git safety + repo snapshot | **COMPLETED** |
| CIP-1 | Route/feature audit + permanent docs (PRD, design system, RTM, quality) | **COMPLETED** |
| CIP-2 | Quiet design baseline + public/legal pages + compact auth polish | **VERIFIED** (HTTP 200 + browser snapshot `/en/how-it-works`) |
| CIP-3 | Buyer discover→blueprint→project continuity verify (no rebuild) | **VERIFIED** |
| CIP-4 | Ops desk usability (BL-010) | **VERIFIED** |
| CIP-5 | Nest read-domain migration slice (off BFF) | **VERIFIED** |

**CIP blockers:** interim Next→DB BFF for non-migrated domains; Paymob not configured; production synthetic wipe forbidden.

**CIP security queue (from auth/arch audits):** BL-026…BL-029 (**VERIFIED**); CIP-3…CIP-5 / BL-030 projects read (**VERIFIED**); BL-030 DB→AI inversion **VERIFIED** (package dep removed).

### CIP-3 — Discover → blueprint → project continuity

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Buyer discovery handoff must survive org creation / login and prefill `/projects/new` from a real blueprint |
| Implementation | `safeWorkspacePath` allows `?fromDiscovery=<uuid>`; org-create `next`; discovery handoff cookie via middleware + generateBlueprint action; projects layout preserves handoff; gated session CTA; loud missing-blueprint errors; DashboardShell on `/discover` |
| Evidence | `tests/signup-intent.test.ts`; `tests/blueprint-project.integration.test.ts`; browser EN prefill + save → “Draft created from blueprint with 2 suggested requirements”; AR RTL + mobile screenshots; `@blinkera/web` production build |

### CIP-4 / BL-010 — Ops desk list usability

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Ops opportunity/proposal desks must filter and page large queues without dumping 200 rows |
| Implementation | `listOpportunitiesForOps` / `listProposalsForOps` status+offset+total; `/admin/opportunities` + `/admin/proposals` filter forms + pagination; EN/AR strings |
| Evidence | `tests/ops-list-query.test.ts`; browser `/en/admin/opportunities?status=published` (138 / page 1 of 6) + `/ar/...&page=2`; web typecheck + production build |

### CIP-5 / BL-030 — Nest projects read domain

| Field | Value |
|---|---|
| Status | **VERIFIED** (projects read migrated; AI inversion residual) |
| Intent | Serve one marketplace read domain from Nest with session authz; stop pretending Nest owns nothing |
| Implementation | `GET /v1/projects` + `ProjectsModule`; health `marketplaceApi.partial.migrated=['projects']`; web `listProjectsViaMarketplaceApi` with BFF fallback; ADR 0010 update |
| Evidence | API unit tests (7); `/health` auth:ready + marketplaceApi partial; unauth `/v1/projects` → 401; browser EN/AR `/projects` shows “served by the Blinkera API (Nest)”; web+api builds |

### AI-10 — Golden evaluation platform

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Deterministic golden suite for AI workflows with honesty constraints; CLI + tests; no fake live-model quality claims |
| Implementation | `@blinkera/ai/golden` (`runGoldenSuite`, 8 scenarios); `pnpm --filter @blinkera/ai eval:golden`; `tests/ai-intelligence-golden.test.ts` |
| Evidence | CLI `blinkera-ai-golden.v1 · PASS · 8/8`; vitest 2/2; AI/database/web typecheck; `@blinkera/web` production build |

### BL-030 residual — AI orchestration out of database

| Field | Value |
|---|---|
| Status | **VERIFIED** (database package no longer depends on `@blinkera/ai`) |
| Intent | Database persists; AI orchestration lives in web/Nest/worker |
| Implementation | Analysis/proposal/CEO/discovery/platform drafts at web/worker; `processQueuedAiRun` takes `AiRunHandlers`; `@blinkera/ai` removed from `database/package.json`; worker owns embedding/research handlers |
| Evidence | database/worker/web typecheck; vitest ai-platform/provider-ecosystem/golden/recommendations/blueprint; `@blinkera/web` production build; browser EN `/blinkera-ceo` + AR RTL `/ar/blinkera-ceo`; `rg "@blinkera/ai" database/src` → comments only |
| Note | Nest BFF unwind for non-projects domains remains open under RT-19 |

### BL-026 — Gate sandbox payment auto-confirm

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Creating a sandbox payment must not silently succeed; confirmation only with explicit non-prod flag |
| Implementation | `sandboxPaymentConfirmEnabled()`; create action leaves PENDING; `confirmSandboxPaymentAction` + `processSandboxWebhook` + webhook route gated; transaction UI split create/confirm |
| Evidence | `POST /api/payments/sandbox/webhook` → 403 when flag off; unit tests in `tests/server-env.test.ts` + `tests/cfm-support-payments.test.ts`; web/database/config typecheck; `@blinkera/web` production build |

### BL-027 — Elevate BFF role checks on CFM/payment mutations

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Forbidden roles must not reach DB mutations; match page workspace guards at the action boundary |
| Implementation | Finance/ops/support `requirePlatform*Workspace` on CFM mutations in `cfm-actions.ts`; hide unlock UI for non-ops; staff-only transaction controls |
| Evidence | Web typecheck + production build; unauthenticated `/finance` + `/transactions/*` → 307; RTL `/ar/login` screenshot |

### BL-028 — Role-aware staff nav + finance unlock UI

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Finance/support/CEO must not see ops-only destinations; unlock controls require ops |
| Implementation | `resolvePlatformStaffNavMode` + `platformStaffNavByMode`; DashboardShell finance nav → `/ops/audit` not `/admin/commerce`; unlock UI gated |
| Evidence | Unit test asserts finance hrefs; web/domain typecheck; `@blinkera/web` production build |

### BL-029 — Finance/support invite + seed seats

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Platform finance/support seats must be provisionable via seed and invitation |
| Implementation | Better Auth custom roles; invitation schema kind-gated; account invite UI; seed `finance@`/`support@`; role-aware enter CTAs + safe workspace paths |
| Evidence | Seed JSON ready; finance login → `/en/finance` + `/ar/finance`; invitation-roles + signup-intent tests; web build |

## Master Product Program (MPP) — from current-state audit

Status vocabulary: `NOT_STARTED` | `IN_PROGRESS` | `BLOCKED` | `COMPLETED` | `VERIFIED`

| Phase | Objective | Status |
|---|---|---|
| MPP-0 | Validate audit vs code; preserve git worktree; branch for execution | **COMPLETED** (branch `exec/master-product-ai-discovery`; vitest baseline 116+7 prior) |
| MPP-1 | AI Business Discovery + editable/approvable Blueprint (core promise) | **VERIFIED** (code+tests+browser approve; project create needs buyer org) |
| MPP-2 | Provider ecosystem typed schemas | **COMPLETED** (domain+sanitize+public profile attrs) |
| MPP-3 | Matching intelligence explainability | **COMPLETED** (opportunity detail + recommendations breakdown) |
| MPP-4 | Proposal intelligence depth | **COMPLETED** (dimension checklist + brief alignment) |
| MPP-5 | Ops workspace polish | **COMPLETED** (actionable empty states + desk jump links) |
| MPP-6 | CFM completion (attachments store, email) | **COMPLETED** local FS store; email **BLOCKED** |
| MPP-7 | Finance / Paymob | `BLOCKED` (credentials) — sandbox preserved |
| MPP-8 | Profiles / reputation metrics | **COMPLETED** (dimension averages + recent reviews on public profile) |
| MPP-9 | CEO intelligence depth | **COMPLETED** (4-week creation activity from live rows) |
| MPP-10 | Synthetic dataset | `COMPLETED` seed path exists (`db:seed-synthetic-pe8`); scale targets open |
| MPP-11 | Design system consistency | **COMPLETED** for DashboardNav hydration fix (browser: no issues overlay on `/discover`) |
| MPP-12 | Platform admin console | **COMPLETED** (read-only directory slice; mutations later) |
| MPP-13 | Playwright / a11y quality | **COMPLETED** (public 4/4 + axe 4/4; auth discovery gated) |
| MPP-14 | Nest domain migration | **COMPLETED** for planned read domains (projects/opportunities/proposals/ops lists) |

### MPP-1 — Buyer Blueprint review & approval

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Intent | Buyer must accept/reject AI-suggested requirements, approve blueprint, and only then create a project — never silent AI→fact promotion |
| Reused | `business-discovery` / `business-blueprint` domain, `ai-discovery` versioning, discovery actions, `/discover/*/blueprint` |
| Implementation | Richer operational needs; provenance labels; topic-adaptive questions; revise/approve APIs; `BlueprintReviewForm`; project create gated on `APPROVED_BY_BUYER`; software-brief coherency filter (no fake manufacturing packs) |
| Tests | discovery/blueprint/golden/projects/requirements-ops suites green this session |
| Browser | Discovery → essentials → generate → accept/reject → **APPROVED_BY_BUYER** → Continue CTA; project page correctly requires buyer workspace (`flash.customerWorkspaceRequired` for ops session) |
| Remaining | Optional confirmable overview-field editors; OpenAI-refined packs when keyed |

### MPP-11 — DashboardShell hydration

| Field | Value |
|---|---|
| Status | **VERIFIED** |
| Implementation | `DashboardNav` defers route-active/expanded UI until mount; `AccountMenu` stable menu id |
| Browser | `/en/discover` reload — no Next.js hydration issues overlay |

### MPP-14 / RT-19 — Nest opportunities read

| Field | Value |
|---|---|
| Status | **COMPLETED** (unit tests); browser Nest path depends on API process |
| Implementation | `GET /v1/opportunities`; health `migrated: ['projects','opportunities']`; web `listOpportunitiesViaMarketplaceApi` + BFF fallback |
| Tests | API vitest **10/10** (was 7); health assertions updated |

### MPP-2 — Typed provider attributes (slice)

| Field | Value |
|---|---|
| Status | **COMPLETED** |
| Implementation | Expanded `providerTypeAttributeFields`; sanitize on save; public `/providers/[slug]` renders filled type-specific attributes only (never invents blanks) |
| Tests | `tests/provider-types.test.ts`; web typecheck |

### MPP-3 — Matching intelligence explainability

| Field | Value |
|---|---|
| Status | **COMPLETED** (unit + typecheck); browser path pending live provider session |
| Intent | Providers must see labeled hard/soft match reasons — never a fake win-rate |
| Implementation | Opportunity detail runs `scoreProviderMatch` with profile + optional embedding similarity; EN/AR signal labels; recommendations list renders `scoreBreakdown`; `getMatchedOpportunityForProvider` joins customer org for eligibility |
| Tests | `tests/ai-platform-slice.test.ts` 4/4; web+database typecheck; API 13/13 |

### MPP-4 — Proposal intelligence depth

| Field | Value |
|---|---|
| Status | **COMPLETED** |
| Intent | Deeper readiness checklist than PE-7 stub — still labeled, never win-rate |
| Implementation | `buildProposalAssistantSignals` dimensions (payment schedule, provider type, category fit, brief token overlap); proposal detail wires opportunity brief + profile signals; EN/AR pass/fail labels |
| Tests | `tests/proposal-assistant.test.ts` 2/2; domain/database/web typecheck |

### MPP-5 — Ops workspace polish

| Field | Value |
|---|---|
| Status | **COMPLETED** |
| Intent | Ops desks must explain empty/filtered queues and jump to the next useful desk |
| Implementation | Actionable empty panels on `/admin/opportunities` + `/admin/proposals`; quick status filters; admin overview desk jump links (verification/commerce) |
| Tests | `tests/ops-list-query.test.ts`; web typecheck |

### MPP-8 — Reputation metrics depth

| Field | Value |
|---|---|
| Status | **COMPLETED** |
| Intent | Public reputation shows recorded multi-dimension averages and recent reviews — never invented ratings |
| Implementation | `getPublishedProviderReputation` dimension avgs; public profile lists recent published reviews + EN/AR dimension labels |
| Tests | provider-ecosystem integration; database/web typecheck |

### MPP-13 — Playwright smoke suite

| Field | Value |
|---|---|
| Status | **COMPLETED** (public smokes); discovery auth path gated |
| Implementation | `@playwright/test`, `playwright.config.ts`, `e2e/smoke/public-routes.spec.ts`, gated `discovery-approve.spec.ts`, `pnpm test:e2e` |
| Evidence | Public smokes **4 passed**; discovery skipped until `BLINKERA_E2E_BUYER_*` set |
| A11y | BL-017 axe critical/serious **4 passed** after `--color-accent-bright` contrast fix |

### MPP-9 — CEO intelligence depth

| Field | Value |
|---|---|
| Status | **COMPLETED** |
| Intent | Deeper CEO view without inventing GMV/forecasts |
| Implementation | `recentActivity` 4 UTC-week creation counts for projects/opportunities/proposals; CEO page EN/AR activity panel |
| Tests | provider-ecosystem CEO assertions; database/web typecheck |

### MPP-6 — CFM attachments store

| Field | Value |
|---|---|
| Status | **COMPLETED** (local FS); email delivery remains **BLOCKED** |
| Intent | Persist real attachment bytes under ACL without inventing downloads |
| Implementation | `@blinkera/domain/attachment-storage` port; local FS store via `BLINKERA_ATTACHMENT_ROOT` or `.local-attachments` in non-prod; multipart upload on messages; download route serves bytes when present, otherwise honest metadata |
| Tests | `tests/attachment-storage.test.ts`; cfm-idor access; domain/web typecheck |
| Blocked | Production email provider; S3/GCS production object store (optional upgrade path) |

### MPP-12 — Platform admin console (BL-014 slice)

| Field | Value |
|---|---|
| Status | **COMPLETED** (read-only); role/category write UIs deferred |
| Implementation | `getPlatformAdminDirectory`; `/admin/platform` EN/AR; ops nav + desk jump; category parent catalog view |
| Tests | provider-ecosystem platform directory; database/web typecheck |
| Remaining | Editable taxonomy without SQL (deferred — seed/migration only); invite UI reused via `/account` |

### MPP-14 — Nest marketplace read migration

| Field | Value |
|---|---|
| Status | **COMPLETED** (planned read domains) |
| Implementation | Nest `GET /v1/projects`, `/v1/opportunities`, `/v1/proposals`, `/v1/ops/opportunities`, `/v1/ops/proposals`; health migrated list; web Nest-first + BFF fallback |
| Tests | API vitest **15/15**; web/api typecheck |

## Progress

| Field | Value |
|---|---|
| Current phase | **External blockers dominate remaining MPP work** |
| Completed | PE-1…PE-9; AI-1…**AI-10**; CFM-1…CFM-16; CIP-0…CIP-5; **BL-012/014/017**; **BL-026…BL-030**; **MPP-0**; **MPP-1 VERIFIED**; **MPP-2…MPP-6**; **MPP-8…MPP-9**; **MPP-11…MPP-14**; **MPP-12** (read + invite handoff) |
| In progress | — |
| Blocked | Production synthetic reset (forbidden by design); live Paymob (**MPP-7**); production email; production object store optional; live taxonomy editor deferred |
| Last verified state | 2026-12-02 continuous: API 15/15; Playwright 8 passed / 1 skipped; Nest ops lists; a11y contrast fix |
| Next exact task | Unblock Paymob/email credentials **or** optional Nest write-domain migration |

## Synthetic data safety (non-negotiable)

1. Inspect environment (dev/staging/production) before any reset.  
2. **Refuse** destructive resets in production.  
3. Backup / confirm before wipe.  
4. Prefer isolated DB + labeled synthetic accounts.  
5. Never email/SMS/payment synthetic users externally.

## Known blockers

- Docker may be unavailable (PGlite for some tests)
- No production email provider
- OpenAI may be absent (labeled deterministic / NLP fallback)
- Payment provider not integrated
- Interim: frontend → database BFF
- Apply migrations `0020`–`0023` on running Postgres (provider ecosystem + AI discovery/blueprint tables)

## Next exact task

1. **BLOCKED — MPP-7:** Configure Paymob credentials (sandbox preserved).  
2. **BLOCKED:** Production email provider.  
3. Optional unblocked: Nest write-domain migration; deeper detail GETs.  
4. Keep honesty labels; never fake payments or invent taxonomy/ratings.

## Session handoff (2026-12-02 continuous)

| Field | Value |
|---|---|
| Branch | `exec/master-product-ai-discovery` |
| Just finished | UI i18n cleanup (nav keys, dispute/SLA/CEO/finance EN↔AR); local wipe + 10k SYNTH users (5k buyer + 5k provider) + 1 CEO + staff; Tailwind @apply migration of `globals.css` (complex brand gradients only remaining); screen-verified AR CEO counts 5000/5000; pushed `exec/master-product-ai-discovery` |
| Current task | Nest draft upsert for proposals; residual finance seed-label i18n |
| Remaining unblocked | Nest proposal draft upsert; optional taxonomy editor product decision; residual EN seed-content labels in finance |
| Last verified state | 2026-12-02: API **22/22**; Nest writes `POST /v1/projects`, `POST /v1/ops/opportunities/prepare`, `POST /v1/proposals/:id/submit`; local wipe+10k SYNTH; AR i18n screen pass; Tailwind globals mostly @apply; branch pushed |
| Failures | None open from this cycle |
| Blockers | Paymob credentials; production email; S3 optional; synthetic prod wipe forbidden |

## Acceptance criteria for “done” work

- Implementation in the correct directory
- Relevant tests pass
- Typecheck/build for affected packages
- This file updated honestly
- No fake success paths
- No unverified “Verified” badges
- No production data wipes for demos
