# BLINKERA MASTER EXECUTION

Persistent source of truth for architecture and implementation. Update after every verified cycle. Do not create competing roadmaps.

**Updated:** 2026-12-02  
**Branch:** `main`  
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
| AI-10 | Golden evaluation platform | `IN PROGRESS` (golden + AI platform slice tests) |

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
| CIP-3 | Buyer discover→blueprint→project continuity verify (no rebuild) | `NOT_STARTED` |
| CIP-4 | Ops desk usability (BL-010) | `NOT_STARTED` |
| CIP-5 | Nest read-domain migration slice (off BFF) | `NOT_STARTED` |

**CIP blockers:** interim Next→DB BFF; Paymob not configured; production synthetic wipe forbidden.

**CIP security queue (from auth/arch audits):** BL-026 sandbox auto-confirm (**P0**), BL-027 BFF role guards (**P0**), BL-028 staff nav (**P1**), BL-029 finance/support seats (**P1**), BL-030 Nest/BFF unwind (**P1**).

## Progress

| Field | Value |
|---|---|
| Current phase | **CIP — next: buyer discovery continuity verify** |
| Completed | PE-1…PE-9; AI-1…AI-9; CFM-1…CFM-16; CIP-0…CIP-2 |
| In progress | CIP-3; AI-10 / PE-10 residual |
| Blocked | Production synthetic reset (forbidden by design); live Paymob (not configured) |
| Last verified state | 2026-12-02: public pages + design docs; `/en/how-it-works` browser snapshot |
| Next exact task | CIP-3 verify discover→blueprint→`/projects/new?fromDiscovery=` |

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

1. CIP-3: verify discover → blueprint → `/projects/new?fromDiscovery=` (already coded; verify, don’t rebuild).  
2. AI-10 golden evaluation scaffolding.  
3. BL-010 ops desk usability.  
4. Keep honesty labels on every AI surface; never fake payments.

## Acceptance criteria for “done” work

- Implementation in the correct directory
- Relevant tests pass
- Typecheck/build for affected packages
- This file updated honestly
- No fake success paths
- No unverified “Verified” badges
- No production data wipes for demos
