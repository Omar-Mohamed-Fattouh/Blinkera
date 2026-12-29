# Blinkera — Single Project Bible

**Updated:** 2026-12-06

This is the **only** project documentation file. All former markdown docs were merged here verbatim under source-path headings so nothing is lost.

**Evolution evidence (single pack):** [run-artifacts/EVOLUTION_COMPLETE.md](run-artifacts/EVOLUTION_COMPLETE.md) · [run-artifacts/EVOLUTION_COMPLETE.json](run-artifacts/EVOLUTION_COMPLETE.json)

**Payments (2026-12-06):** Stripe Test Mode platform-fee billing shipped. **Buyer Submit-to-Ops is gated** on a verified project-linked Blinkera service fee paid via **in-app Payment Element** (PaymentIntent + webhook authority — not Hosted Checkout for this path). Fee = configurable % of project budget (Test seed 2% USD); budget itself is never collected. Org `/billing` Checkout remains for non-project fees. Legacy already-approved projects backfilled as `not_required_legacy` (no retro charge). Live Mode gated (`LIVE_NOT_CONFIGURED` — Egypt eligibility blocker). Full report: [docs/PAYMENTS_IMPLEMENTATION_REPORT.md](docs/PAYMENTS_IMPLEMENTATION_REPORT.md).

**Layout note (2026-12-03):** workspace shared libraries moved from `packages/` → `shared/`. Historical mentions of `packages/auth|config|contracts|domain|worker` mean `shared/...`. Product pillars remain `frontend/`, `backend/`, `ai/`, `database/`.

Historical links inside merged sections that still point at old paths like `SYSTEM_DESIGN.md` or `docs/...` refer to **sections in this same file** (see the table of contents below). Do not recreate those files.

## Auth layout, button loading, and mobile viewport (2026-12-29)

- The public login page uses the same split layout as signup, in English and Arabic. Staff login through operations links keeps the operations sign-in shell.
- Submit buttons show a spinner while a form is pending. Join path buttons and other submit buttons that are not already handled by `SubmitButton` get the same busy state.
- Mobile pages lock overscroll so dragging past the top or bottom no longer pulls the page and leaves a gap. The join page fills the mobile viewport, and its path cards keep a horizontal icon-and-text layout on small screens.
- The Google sign-in button stays visible while Google Identity Services loads, without a separate loading sentence. After a Google sign-in or link succeeds, the same button shows a spinner until the next page opens, and the redirect banner is not shown. Mobile viewport height follows the visible screen, including when the keyboard opens, so pages do not leave a leftover band at the bottom or jump extra when typing.
- Google sign-in on the production site requires `GOOGLE_CLIENT_ID` in the Vercel production environment and `https://blinkera.vercel.app` in the OAuth client's authorized JavaScript origins.
- GitHub Quality installs Playwright Chromium with `@playwright/test` 1.66.1, which supports the Ubuntu 26.04 `ubuntu-latest` runner.

## Discovery language fixes (2026-12-28)

- AI Discovery replies in Arabic when the customer writes in Arabic, including on an English page. A later short reply with no Latin letters stays Arabic if the conversation is already Arabic.
- Voice dictation uses Egyptian Arabic when the page, conversation, draft, or browser language is Arabic, so Arabic speech is transcribed as Arabic.
- Root Vitest resolves Next.js modules from the hoisted install, which GitHub Actions uses.

## Production quality improvements (2026-12-27)

- Removed the mobile header refresh button and aligned a borderless three-line menu with the brand. Loading states use a centered money bag that fills with Blinkera green, with the top navigation progress line retained. Notifications keep their actions in three-dot menus.
- Hardened authorization, provider draft isolation, authentication rate limits, uploads, logging, realtime session checks, and Stripe platform-fee processing. No database migration or new dependency was added.
- Reduced server-side data fetching and client translation payloads, improved accessibility, and added bilingual SEO metadata with private pages excluded from indexing.
- Optional settings: `AUTH_TRUSTED_IP_HEADER` identifies a trusted client-IP header outside Vercel; `BLINKERA_WEB_VITALS=1` enables sampled performance logging. Stripe webhooks should also receive refund and dispute events. Seeding a platform owner outside local development requires explicit `PLATFORM_OWNER_EMAIL` and `PLATFORM_OWNER_PASSWORD`.
- Added `.github/workflows/quality.yml`. The user requested separate audit deliverables for this work; results and remaining issues are in [FINAL_ENGINEERING_QUALITY_REPORT.md](FINAL_ENGINEERING_QUALITY_REPORT.md) and the related audit files it links.

## Responsive interface improvements (2026-12-27)

- Updated the shared dashboard, public pages, provider workspace, notifications, discovery, and footer layouts for smaller screens. Data tables become labeled cards on mobile.
- Added touch pull-to-refresh with a visible indicator and a warning before discarding edited form data. The mobile dashboard header includes messages and notifications shortcuts.
- Added route loading indicators and navigation progress. The Google sign-in button displays a label matching the page language while retaining Google's authentication control.
- Shared ecosystem pages use the same verified organization fallback as the dashboard. Users without a workspace see setup options on Proposals and deals; server-side authorization remains enforced.
- The complete simulated interview transcripts and analysis are in [BLINKERA_INTERVIEWS.md](BLINKERA_INTERVIEWS.md), created as a separate file at the user's request.
- Verification: frontend production build, typecheck, and focused lint passed; 23 tests passed across provider ecosystem, Google authentication, signup verification, and user messages. Browser checks covered public, buyer, provider, and operations pages, including Arabic and English mobile views and desktop.

## Egyptian marketplace journey simulation (2026-12-27)

500 simulated personas with realistic Egyptian names and business contexts were registered and email-verified in the isolated local database `blinkera_egypt_journey`. Emails used a local outbox and payments used Stripe test mode. These are simulated users, not real customers. The main user database was not populated with this simulation.

- Personas: 280 providers (41 individuals), 200 buyers, 12 team members, and 8 platform staff; 366 Arabic and 134 English; 173 mobile personas; 36 cities; 74 specialties.
- Projects: 200 created, 180 analyzed (48 Gemini, 132 deterministic development adapter), 140 published after verified test payments. 1,162 matches, 391 proposals, 28 completed and reviewed engagements, and 20 disputes.
- Fixed: verification redirect; Arabic digits and budget currency (percentage fees now follow the budget currency); project category focus; Egyptian geographic matching and capacity; batched matching and deal loading; editing draft projects; support ticket transitions; opportunity closure and project completion after bilateral completion; bilateral consent for legacy Operations agreements; visibility of Operations agreements without a negotiation thread; Arabic notifications and category labels; provider navigation; status-specific project guidance and mobile summary layout.
- Deployment requirement: apply migration `database/drizzle/0045_project_updated_event.sql` to other databases before deploying these changes. It has been applied to both local databases.
- Historical data: earlier isolated agreements and completed projects were reconciled directly in the isolated database. An existing main-database project with budget `EGP 950,000` was previously charged a $19,000 test fee; that historical payment was left unchanged for finance review.
- Verification: 67 focused tests passed across geographic matching, related-provider matching, provider intelligence integration, focused categories, localized budgets, and localized notifications. Frontend, backend, shared domain, and AI typechecks passed. Database typecheck retains five errors in `database/scripts`. Browser checks covered desktop and mobile.
- Remaining: provider onboarding length (parked by the user; preserve profile differentiation); high notification volume for platform staff; slow Operations, messages, and provider directory pages on the local development server; mixed Arabic wording; historical matches created before the geography fix; weaker validation in some legacy sandbox payment and refund flows. Full test suite and production builds were not rerun at the end of this simulation.

### Buyer and provider messaging distinction (2026-12-27)

- Conversations identify buyer, provider, shared buyer–provider, and internal audiences. Each message identifies its sender as buyer, provider, Blinkera team, or an automated message. Operations can filter the inbox by audience, and reply controls, quick replies, and new-conversation recipients reflect the audience.
- Support tickets opened by providers record the requester as a provider. Welcome messages follow the recipient's role, and an unanswered personal welcome is reused when the user creates their first organization. Unanswered legacy buyer welcomes sent to providers are corrected automatically; conversations containing replies are preserved.
- The messages inbox now loads all accessible conversations and displays them in increments of 60. Previously it stopped at 80 conversations. The new-conversation recipient list previously stopped at 100 organizations ordered by kind, which could exclude every provider.
- The main local platform owner was given access to the isolated simulation at `http://localhost:3002`, including copies of historical platform notifications. The simulation remains separate from the main database.
- Verification: 44 tests passed across conversation roles, chat access, support, and provider intelligence. Focused lint and frontend typecheck passed; database typecheck retains the five existing errors in `database/scripts`. Browser checks covered Arabic desktop and mobile and English desktop for Operations, plus buyer and provider views of a shared conversation.

### Simulation data on the local main platform (2026-12-27)

- After the user reported that the main Operations platform did not show the simulated marketplace, the 500 simulated users and their related projects, proposals, conversations, notifications, and files were imported into the local main database `blinkera`. Existing records were preserved. A backup was saved to `D:\blinkera-egypt\backups\blinkera-before-import-2026-12-27T12-34-12-390Z.dump`, and the import was first tested on a restored copy. Migration `0045_project_updated_event.sql` was applied to the local main database.
- Imported simulated platform staff have no password on the main platform. Emails to reserved `example.com` simulation addresses remain in the local outbox. New welcome conversations prefer non-simulated platform staff.
- The Operations directory supports search, account-type filters, and pagination across all users and organizations. The Operations inbox and verification queue load all accessible records, and support-ticket filters are applied before limiting results.
- Verification: 19 focused tests passed before the final welcome-author adjustment; 7 conversation and directory tests passed afterward. Focused lint and frontend typecheck passed. Browser checks on `localhost:3000` covered the Operations dashboard, directory pagination and search on desktop and mobile, messages, notifications, and support.

## Email signup and verification flow (2026-12-27)

- Successful email registration redirects to `/register/check-email`. A signed, HttpOnly, one-hour cookie stores the pending email, buyer or provider intent, delivery status, and any safe continuation path. Both verification pages display the email as text and ask only for the six-digit code.
- Completing the six digits submits the code automatically. A valid code verifies the account, creates a session, and opens the buyer or provider onboarding page, the existing workspace, or the saved continuation path. An invalid code leaves the user signed out.
- Registering with an existing verified email reports that the account already exists. Registering with an existing unverified email, or signing in to an unverified account, sends a new code and opens verification. Delivery failures are shown on the verification page, where the user can resend the code. The verification pages no longer display local development codes.
- Verification: 20 tests passed across signup verification, authentication, Google authentication, and user messages. Frontend and shared authentication typechecks and focused lint passed. Browser checks covered English desktop buyer signup, Arabic mobile provider signup, resend, incorrect codes, automatic verification, returning through login, duplicate accounts, and password-reset code entry, using reserved local test addresses.

## How agents and humans should use this file

1. Start every session by reading **Session handoff / Master execution** sections (`SOURCE: BLINKERA_MASTER_EXECUTION.md`).
2. Treat architecture/ADR sections as the target topology.
3. Do not create competing markdown roadmaps. Update **this file only**.
4. Root `README.md` / `AGENTS.md` stay as short pointers only.

## Table of contents (merged sources)

1. [AGENTS.md](#source-agents-md)
2. [README.md](#source-readme-md)
3. [BLINKERA_MASTER_EXECUTION.md](#source-blinkera-master-execution-md)
4. [BLINKERA_NEXT_ACTIONS.md](#source-blinkera-next-actions-md)
5. [BLINKERA_SYSTEM_HEALTH.md](#source-blinkera-system-health-md)
6. [BLINKERA_EXECUTION_LOG.md](#source-blinkera-execution-log-md)
7. [BLINKERA_MASTER_DEVELOPMENT_BACKLOG.md](#source-blinkera-master-development-backlog-md)
8. [BLINKERA_IMPROVEMENT_BACKLOG.md](#source-blinkera-improvement-backlog-md)
9. [BLINKERA_CURRENT_STATE_AUDIT.md](#source-blinkera-current-state-audit-md)
10. [SYSTEM_DESIGN.md](#source-system-design-md)
11. [docs/architecture/DECISIONS.md](#source-docs-architecture-decisions-md)
12. [docs/product/BLINKERA_PRODUCT_VISION.md](#source-docs-product-blinkera-product-vision-md)
13. [docs/product/BEGINNER_BUSINESS_JOURNEY.md](#source-docs-product-beginner-business-journey-md)
14. [PRODUCT_REQUIREMENTS.md](#source-product-requirements-md)
15. [REQUIREMENTS_TRACEABILITY.md](#source-requirements-traceability-md)
16. [FEATURE_MATRIX.md](#source-feature-matrix-md)
17. [ROUTE_INVENTORY.md](#source-route-inventory-md)
18. [DESIGN_SYSTEM.md](#source-design-system-md)
19. [docs/progress/IMPLEMENTATION_LOG.md](#source-docs-progress-implementation-log-md)
20. [QUALITY_REPORT.md](#source-quality-report-md)
21. [AI_QUALITY_REPORT.md](#source-ai-quality-report-md)
22. [QA_AUDIT_REPORT.md](#source-qa-audit-report-md)
23. [QA_TEST_STRATEGY.md](#source-qa-test-strategy-md)
24. [SECURITY_AUDIT.md](#source-security-audit-md)
25. [UI_UX_AUDIT.md](#source-ui-ux-audit-md)
26. [USER_JOURNEY_RESULTS.md](#source-user-journey-results-md)
27. [.github/prompts/continue-project.prompt.md](#source-github-prompts-continue-project-prompt-md)
28. [ai/python/README.md](#source-ai-python-readme-md)
29. [docs/architecture/adr/0002-authentication-and-tenancy.md](#source-docs-architecture-adr-0002-authentication-and-tenancy-md)
30. [docs/architecture/adr/0003-projects-and-provider-profiles.md](#source-docs-architecture-adr-0003-projects-and-provider-profiles-md)
31. [docs/architecture/adr/0004-application-topology.md](#source-docs-architecture-adr-0004-application-topology-md)
32. [docs/architecture/adr/0005-persistence-orm.md](#source-docs-architecture-adr-0005-persistence-orm-md)
33. [docs/architecture/adr/0006-design-system.md](#source-docs-architecture-adr-0006-design-system-md)
34. [docs/architecture/adr/0007-identity-and-rbac-expansion.md](#source-docs-architecture-adr-0007-identity-and-rbac-expansion-md)
35. [docs/architecture/adr/0008-project-opportunity-separation.md](#source-docs-architecture-adr-0008-project-opportunity-separation-md)
36. [docs/architecture/adr/0009-multi-requirement-opportunities.md](#source-docs-architecture-adr-0009-multi-requirement-opportunities-md)
37. [docs/architecture/adr/0010-nest-api-readiness.md](#source-docs-architecture-adr-0010-nest-api-readiness-md)
38. [docs/architecture/adr/0011-provider-ecosystem-2.md](#source-docs-architecture-adr-0011-provider-ecosystem-2-md)
39. [docs/architecture/adr/0012-ai-intelligence-engine-2.md](#source-docs-architecture-adr-0012-ai-intelligence-engine-2-md)
40. [docs/architecture/adr/0013-cfm-communication-finance.md](#source-docs-architecture-adr-0013-cfm-communication-finance-md)
41. [e2e/README.md](#source-e2e-readme-md)
42. [frontend/AGENTS.md](#source-frontend-agents-md)
43. [screenshots/README.md](#source-screenshots-readme-md)

---

## SOURCE: `AGENTS.md`

<a id="source-agents-md"></a>

# AGENTS.md

Blinkera is an AI-powered managed B2B marketplace and business brokerage platform.

## Progress sources of truth

- [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) — persistent execution plan and progress
- [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) — target architecture
- Supporting ADRs: [docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md)

Use the master execution file at the start of every session. Do not create competing roadmaps.

## Engineering loop

PLAN → INSPECT → IMPLEMENT → TEST → VERIFY → REVIEW → DOCUMENT → NEXT TASK.

Work in complete, verifiable vertical slices. Do not generate decorative pages or claim features that lack working, tested behavior. Update the master execution file after each cycle. Run relevant quality gates before marking work complete.

## Project guardrails

- Strict TypeScript; separate UI, domain, and infrastructure.
- Four architectural directories: `frontend/`, `backend/`, `ai/`, `database/`.
- Shared libraries may live under `packages/` (`auth`, `config`, `contracts`, `domain`, `worker`).
- Validate untrusted input at every server boundary.
- Enforce authentication, authorization, and tenant isolation on the server.
- Target topology: Next.js web + NestJS API + worker. Persist with Drizzle. Identity via Better Auth.
- Keep prompts versioned; validate AI outputs; require approval before publishing or awarding.
- Never label deterministic/demo behavior as AI, production data, or a completed integration.
- Never commit credentials or hide errors behind success-shaped fallbacks.
- Preserve existing verified slices; migrate them deliberately.
- Decimal-safe money only; no fake payment success; no escrow claims without licensed arrangements.

## Quality gates

- Focused tests for each changed business rule or endpoint.
- Full test suite and production builds for affected apps before completing a phase.
- Lint and typecheck when available.
- Document unavailable infrastructure as blockers; never report them as passing.

---

## SOURCE: `README.md`

<a id="source-readme-md"></a>

# Blinkera

AI-powered business solutions and provider sourcing platform. A customer explains a goal in plain language; Blinkera identifies multi-category needs, Operations reviews, providers propose per need, and humans make commercial decisions.

This repository is under active implementation — **not production-ready**.

Progress: [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) · [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) · [Product vision](docs/product/BLINKERA_PRODUCT_VISION.md)

## Architecture

```text
frontend/   Next.js UI (public + buyer/provider/ops workspaces; interim BFF)
backend/    NestJS API (session boundary + modules as they migrate)
ai/         Adapters + Python NLP/ML service (`ai/python`)
database/   Drizzle schema, migrations, repositories
packages/   auth, config, contracts, domain, worker
```

## What works today

- Better Auth, organizations (`customer` / `provider` / `platform`)
- Buyer project intake + analysis (`deterministic_dev` / `python_nlp` / OpenAI-when-keyed)
- **Requirements** extracted into `project_requirements` (multi-need model)
- Ops can prepare **one opportunity per requirement** (not one post for the whole world)
- Proposals, scoring, shortlist, recommendations, agreements, commission ledger records
- Local platform owner (`pnpm db:seed-platform-owner`): one seat `Omar Fattouh` · `omar@blinkera.local` / `BlinkeraPlatform1!` → `/platform` (ops + finance + support + CEO desks)
- Demo marketplace volume: `pnpm db:seed-demo-marketplace` → 50 buyers / 100 projects / 80 providers / competing scored proposals (labeled demo data)
- Ops can add/edit/reject/clarify requirements on `/admin`; buyers answer on `/clarifications`; recommendations are grouped by category/need

Honest gaps: Nest domain migration, clarification chat, payment/escrow, production email.

## Local development

```powershell
Copy-Item .env.example .env
pnpm install
docker compose up -d
pnpm run db:migrate
pnpm run db:seed
pnpm run db:seed-platform-owner
pnpm run dev
```

Optional NLP: `pnpm nlp:train` then `pnpm nlp:dev` with `BLINKERA_AI_PROVIDER=python_nlp`.

## Quality checks

```powershell
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build
```

---

## SOURCE: `BLINKERA_MASTER_EXECUTION.md`

<a id="source-blinkera-master-execution-md"></a>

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
| PE-8b | World simulation 1k buyers / 5k providers (local gated) | **REMOVED** — local experiment data, artifacts, and world-sim scripts wiped 2026-12-05 |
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
| Completed | PE-1…PE-9; PE-8b experiment **removed**; AI-1…**AI-10**; CFM-1…CFM-16; CIP-0…CIP-5; **BL-012/014/017**; **BL-026…BL-030**; **MPP-0**; **MPP-1 VERIFIED**; **MPP-2…MPP-6**; **MPP-8…MPP-9**; **MPP-11…MPP-14**; **MPP-12** (read + invite handoff) |
| In progress | — |
| Blocked | Production synthetic reset (forbidden by design); live Paymob (**MPP-7**); production email; production object store optional; live taxonomy editor deferred |
| Last verified state | 2026-12-05 evening: experiment wipe — 0 projects; staff + Elmora account preserved; world-sim scripts/artifacts/reports removed |
| Next exact task | Unblock Paymob/email **or** Nest write-domain migration **or** continue product UX |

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

## Session handoff (2026-12-06 evolution)

| Field | Value |
|---|---|
| Branch | local working tree |
| Just finished | **Single evidence pack** — only `run-artifacts/EVOLUTION_COMPLETE.md` + `.json` remain; OG share metadata wired |
| Current task | Persist full batches; food/cold-chain packs; batch 03; set public HTTPS `BETTER_AUTH_URL` and verify WhatsApp card |
| Remaining unblocked | Category packs; chat/notifications/security suites; CEO demo exclusion; synthetic scale beyond demo seed |
| Last verified state | DB: 131 users / 100 projects / 80 providers / 137 opportunities / 548 proposals / 43 categories. Tests: `projects` + `provider-types` green. |
| Failures | Gemini quota/fetch — not claimed as live AI success |
| Blockers | Gemini quota (or missing OpenAI key) for live inference evaluation; Paymob; production email |

## Acceptance criteria for “done” work

- Implementation in the correct directory
- Relevant tests pass
- Typecheck/build for affected packages
- This file updated honestly
- No fake success paths
- No unverified “Verified” badges
- No production data wipes for demos

---

## SOURCE: `BLINKERA_NEXT_ACTIONS.md`

<a id="source-blinkera-next-actions-md"></a>

# Blinkera Next Actions

Precise resume point. **Updated:** 2026-12-05 (Requirements intelligence + buyer Review redesign)

## Just finished

- **2026-12-05:** wiped local experiment projects + world-sim artifacts/scripts/reports.
- **Requirements intelligence:** apparel need titles (not category labels); suppliers/professional-services gated; packaging optional; business completeness ≠ analysis complete / ≠ publish readiness
- **Buyer Review redesign:** customer needs (`buyer_decision`) vs optional recommendations vs info notices; `[ops-internal]` hidden from buyers; confirm ≠ publish Opportunity
- **Project wipe:** buyer `deleteProjectForBuyer` (hard delete if no opportunities; else cancel); migration `0035_requirement_buyer_review`
- **MDB-014** Empty shortlist / all-rejected recovery (ops + buyer UX)
- **MDB-024** Provider delist withdraws open proposals/matches + buyer `proposal_withdrawn` notify
- **MDB-025** Last-owner guard + ownership transfer on `/account`
- **MDB-026** Nest provider profile GET/save/transition (Nest-first + BFF fallback)
- **MDB-027** Mid-flight transaction cancel cancels open milestones
- **MDB-020** Platform staff role writes on `/admin/platform` (taxonomy still seed-only)

## Do now (unblocked)

1. Apply migrations `0030_proposal_expiry` + `0031_proposal_withdrawn_notification` when local Postgres is up
2. Residual Nest BFF: **CFM domains** (conversations/support/finance writes)
3. Optional: localized category catalog labels; re-run demo seed
4. **MDB-022** hydration re-verify EN+AR dashboards

## Blocked

- MDB-090 Paymob · MDB-091 email · MDB-092 S3

## Resume commands

```powershell
cd "D:\Blinkera"
pnpm --filter @blinkera/database run db:migrate
pnpm --filter @blinkera/api exec vitest run src/providers src/health
pnpm exec vitest run tests/provider-delist.integration.test.ts tests/membership.integration.test.ts tests/cfm-support-payments.test.ts
# Restart Nest so new routes load:
# API_PORT=3001 pnpm --filter @blinkera/api run start
```

## Source of truth
- `BLINKERA_MASTER_EXECUTION.md` · `BLINKERA_MASTER_DEVELOPMENT_BACKLOG.md` · `BLINKERA_EXECUTION_LOG.md`

---

## SOURCE: `BLINKERA_SYSTEM_HEALTH.md`

<a id="source-blinkera-system-health-md"></a>

# Blinkera System Health

Honest readiness snapshot. **Updated:** 2026-12-03

## Runtime topology

| Layer | Status | Notes |
|---|---|---|
| Frontend (Next.js) | Local ready | Account membership management; provider delist warning; cancel mid-flight UX |
| Backend (NestJS) | Partial marketplace API | + provider profile GET/save/transition |
| Database | Local ready | 0030/0031 pending live apply if Postgres was down |
| AI | Deterministic + optional OpenAI/NLP | |
| Payments | Sandbox only | Paymob BLOCKED |
| Email | Outbox | Production BLOCKED |

## Nest marketplace migrated (health flags)

Prior list plus `provider-profile`, `provider-profile-save`, `provider-profile-transition`.

Remaining BFF: **CFM domains** (conversations/support/tickets/finance mutations).

## Quality evidence (this cycle)

| Gate | Result |
|---|---|
| MDB-014 recovery | passed |
| MDB-024 delist integration | passed |
| MDB-025 membership | passed |
| MDB-026 Nest providers/health | passed |
| MDB-027 cancel mid-flight | passed |
| Migration 0030 | pending live DB / PGlite OK |
| Migration 0031 | pending live DB / PGlite OK |

## Blockers

1. Paymob credentials
2. Production email
3. Optional S3

---

## SOURCE: `BLINKERA_EXECUTION_LOG.md`

<a id="source-blinkera-execution-log-md"></a>

# Blinkera Execution Log

Append-only session evidence. Newest first.

---

## 2026-12-05 — Wipe local experiment data + files

### Removed
- All remaining test projects (clothing) + analyses/requirements
- `artifacts/`, `run-artifacts/`, `BLINKERA_COMPLETE_PLATFORM_QUALITY_REPORT.md`
- `database/scripts/world-simulation/` and `db:world-sim-*` package scripts

### Preserved
- Product source, migrations, config
- Local staff (`ops@` / `ceo@` / `finance@` / `support@`)
- User account `omarmfattouh00@gmail.com` + Elmora org (empty of projects)

---

## 2026-12-05 — Platform quality reset (world-sim cleanup)

### Completed
- Backup local DB → `run-artifacts/run-2026-12-05-platform-quality-01/backup/blinkera-pre-cleanup.dump`
- Scoped cleanup `pnpm db:world-sim-cleanup` (`DELETE_WORLD_SIM_ONLY`) — removed 6000 synth users/orgs; preserved staff + Elmora
- Baseline: 5 users, 2 orgs, 2 projects; Nest health ok; ops login 200; vitest 29/29 focused
- Single report: `BLINKERA_COMPLETE_PLATFORM_QUALITY_REPORT.md`
- **Cycle 2:** deleted `artifacts/blinkera-world-simulation/`; fixed post-auth allowlist (`/admin/platform`, UUID details); Ops login prefill for `next=/admin*`; awaiting-review list on `/admin`; vitest 24/24 on touched suites

### Blocked / not run
- Live OpenAI (`OPENAI_API_KEY` empty)
- Full buyer/provider/chat/finance/security/perf matrices

---

## 2026-12-05 — World simulation (6k synthetic accounts)

### Completed
- Gated generators under `database/scripts/world-simulation/` (`BLINKERA_ALLOW_WORLD_SIM`, `BLINKERA_CONFIRM_WORLD_SIM=SYNTHETIC_LOCAL_ONLY`, large-mode confirm; localhost DB only)
- Full manifest seed `blinkera-world-sim-v1`: 1,000 buyers, 5,000 providers, 1,000 projects → local PG `127.0.0.1:5433`
- Offline deterministic requirements + matching eval: **927 PASS / 73 WARN / 0 FAIL** (`openaiConfigured: false`)
- Reports: `artifacts/blinkera-world-simulation/` (20 Markdown + JSONL/CSV traces)

### Commands
```powershell
$env:BLINKERA_ALLOW_WORLD_SIM='1'
$env:BLINKERA_CONFIRM_WORLD_SIM='SYNTHETIC_LOCAL_ONLY'
$env:BLINKERA_WORLD_SIM_MODE='full'
$env:BLINKERA_WORLD_SIM_CONFIRM_LARGE='1'
pnpm db:world-sim-manifest
pnpm db:world-sim-eval
pnpm db:world-sim-seed
```

### Honesty / remaining
- Live OpenAI discovery **BLOCKED** (no key)
- Proposal/ops/finance/security/chaos/HTTP performance / hundreds of deep E2E journeys **NOT RUN**
- Not a production-readiness certificate

---

## 2026-12-05 — Requirements intelligence + Review workflow + project delete

### Root causes addressed
- Review tab mixed customer Accept/Reject with ops-internal brief/matching tasks
- Requirement titles were category-shaped; suppliers false-positives; completeness looked like 100% when AI finished
- Customer confirmation path was analysis-item Accept, not independent need confirmation; approve did not publish but UI language blurred stages

### Completed
- Domain apparel pack + classification helpers; persist `requiredness` / `missing_information` / `buyer_decision` (migration 0035)
- Buyer confirm / reject / postpone / edit; delete project; Review tab hierarchy EN+AR
- Approve analysis = preliminary ops handoff only; ops-internal auto-acknowledged; notices not Accept/Reject

### Evidence
```text
pnpm --filter @blinkera/database run db:migrate
→ migrations applied (0035_requirement_buyer_review)

pnpm exec vitest run tests/projects.test.ts tests/requirements-ops.test.ts tests/requirement-buyer-review.test.ts tests/ai-project-analysis.test.ts
→ 4 files / 25 tests passed

Browser EN+AR on project 4b2a8e18… (EGP 50k beginner clothing):
- Review shows Design / Fabric / Manufacturing / Branding; no packaging; no suppliers; no ops-internal Accept/Reject
- Confirm need → preserved; Not needed on branding → preserved; Send to ops → status معتمد/approved, notice “nothing was published”
- Delete project control present; Nest API 503 falls back to BFF (pre-existing when API down)
```

### Remaining limitations
- Nest marketplace detail may omit new requirement fields until API restart (frontend defaults pending/required)
- Buyer “Explain why” uses stored reason text (honesty-labeled), not a new live model call
- Dependency titles not yet loaded into Review cards (readiness still independent per need)
- Analysis body text stays in the locale used at submit (AR chrome + EN need copy if analysis ran in EN)

---

## 2026-12-03 — MDB-014/024/025/026/027/020 product + Nest batch

### Completed
- **MDB-014:** Confirmed `needsProposalRecovery` + ops recovery banner; buyer recommendations empty recovery strip (EN/AR)
- **MDB-024:** Delist withdraws open proposals + marks matches withdrawn; buyer `proposal_withdrawn` notifications; unlist warning UX
- **MDB-025:** Membership domain guards; remove/transfer DB helpers; `/account` members management UI
- **MDB-026:** Nest `ProvidersModule` GET/POST profile + transition; Nest-first workspace actions; health flags
- **MDB-027:** Transaction cancel cancels open milestones; finance UI cancel statuses
- **MDB-020:** Platform owner staff role updates on `/admin/platform` (taxonomy remains seed/migration)

### Evidence
```text
pnpm exec vitest run tests/proposals.test.ts
→ passed (incl. MDB-014)

pnpm exec vitest run tests/projects.test.ts tests/provider-delist.integration.test.ts
→ passed (MDB-024)

pnpm exec vitest run tests/membership.test.ts tests/membership.integration.test.ts
→ passed (MDB-025 + MDB-020)

pnpm --filter @blinkera/api exec vitest run src/providers src/health
→ 9 passed (MDB-026)

pnpm exec vitest run tests/cfm-support-payments.test.ts
→ passed (MDB-027)

Migrations 0030 + 0031: apply when Postgres up (PGlite applies in tests).
```

### Next
- Apply 0030/0031 when DB up; CFM Nest residual; category i18n optional

---

## 2026-12-03 — MDB-013 buyer change-request after publish

### Completed
- Domain: `buyerMustUseChangeRequestFlow`, `canMutateRequirementWithOpportunity`
- Project detail notice linking clarifications + support when approved/active
- Requirement updates already/now explicitly blocked when opportunity linked

### Evidence
```text
pnpm exec vitest run tests/projects.test.ts -t "MDB-013"
→ passed
```

### Next
- MDB-014 empty shortlist recovery; CFM Nest; apply 0030 when DB up

---

## 2026-12-03 — MDB-011 AR analysis templates + bilingual seed names

### Completed
- Deterministic analysis `locale: 'ar'` for summary, title confirm, requirement description/reason
- `submitProjectAnalysisAction` passes `getLocale()` into AI analyze + DB submit
- Demo marketplace seed buyer/provider names bilingual EN/AR

### Commands / evidence
```text
pnpm exec vitest run tests/projects.test.ts -t "Arabic deterministic"
→ 1 passed
```

### Honest residual
- Category catalog labels remain English; OpenAI/NLP adapters still EN; existing DB rows need re-seed for bilingual org names.

### Next
- Apply 0030 when Postgres up; CFM Nest / provider profiles; MDB-013+

---

## 2026-12-03 — MDB-012 proposal expiry + shortlist withdraw

### Completed
- Domain: `expired` status; shortlisted→withdrawn; `computeProposalExpiresAt` (30d); `canExpireProposal`
- Schema/migration `0030_proposal_expiry` (`expires_at`, status check, nullable event actor, `expired` event)
- Submit sets `expiresAt`; `expireDueProposals` on provider/ops list reads
- EN/AR `expired` proposal label

### Commands / evidence
```text
pnpm exec vitest run tests/proposals.test.ts tests/proposal-expiry.integration.test.ts
→ 2 files, 4 passed

Live db:migrate for 0030: blocked (Postgres ECONNREFUSED on configured port). PGlite applies 0030 in tests.
```

### Next
- MDB-011 i18n seed residue; apply 0030 when DB up; CFM Nest / provider profiles

---

## 2026-12-03 — MDB-009 customer negotiation post + MDB-010 clarification threads

### Completed
- **MDB-009:** Nest `POST /v1/negotiations/:threadId/messages` + Nest-first `negotiation-actions`; health `customer-negotiation-post`.
- **MDB-010:** Schema `requirement_clarification_messages`; migration `0029` with backfill; ask/answer append messages; buyer clarifications page shows thread; ops requirement panel shows thread; Nest ops overview maps `clarificationMessages`.

### Commands / evidence
```text
pnpm --filter @blinkera/api test -- --run src/negotiations src/health
→ focused tests passed (incl. customer post)

pnpm --filter @blinkera/database run db:migrate
→ migrations applied successfully (0029)

pnpm exec vitest run tests/requirements-ops.test.ts -t "clarification thread author"
→ 1 passed

pnpm --filter @blinkera/web exec tsc --noEmit
→ exit 0 (session)
```

### Follow-up evidence
```text
pnpm exec vitest run tests/clarification-threads.integration.test.ts
→ 1 passed (ask → answer → follow-up keeps 3 messages)
```
- MDB-010 marked **VERIFIED**.

### Next
- MDB-011 residual EN seed localization; MDB-012 proposal expiry edges

---

## 2026-12-03 — MDB-007 requirements + MDB-008 negotiations/agreements

### Completed
- **MDB-007:** Nest `OpsRequirementsController` create/update/reject/cancel/clarify; marketplace-api + admin-actions Nest-first; health `ops-requirements`.
- **MDB-008:** Nest provider `POST /v1/proposals/:id/negotiation/messages`; `NegotiationsModule` with `GET /v1/negotiations`, detail, `GET /v1/agreements`; web Nest-first for negotiations list/detail, agreements list, provider post action.

### Commands / evidence
```text
pnpm --filter @blinkera/api test -- --run src/requirements src/negotiations src/proposals/proposals.service.test.ts src/health/health.controller.test.ts
→ 4 files, 41 tests passed

pnpm --filter @blinkera/api exec tsc --noEmit
pnpm --filter @blinkera/web exec tsc --noEmit
→ (running / see session)
```

### Next
- MDB-010 clarification thread depth; residual BFF (customer negotiation post, CFM, provider profiles)

---

## 2026-12-03 — MDB-005 recommendations + MDB-006 ops overview

### Completed
- **MDB-005:** Nest `RecommendationsController` `GET /v1/recommendations`; service maps ISO `shortlistedAt`; web `listRecommendationsViaMarketplaceApi`; Nest-first `/recommendations` + projects recommendation count; health `recommendations`.
- **MDB-006:** Nest `OpsOverviewController` `GET /v1/ops/overview`; composes ready projects + recent opportunities + proposal inbox total; web `getOpsOverviewViaMarketplaceApi`; admin desk Nest-first with BFF fallback; health `ops-overview`.

### Commands / evidence
```text
pnpm --filter @blinkera/api test -- --run src/proposals/proposals.service.test.ts src/opportunities/opportunities.service.test.ts src/health/health.controller.test.ts
→ 3 files, 38 tests passed
```

### Files
- Nest: `recommendations.controller.ts`, `proposals.service.ts`, `ops-overview.controller.ts`, `opportunities.service.ts`, `health/*`
- Web: `marketplace-api.ts`, `recommendations/page.tsx`, `projects/page.tsx`, `admin/page.tsx`

### Next
- MDB-007 Nest requirements ops mutations

---

## 2026-12-03 — Nest reads + SEO + Messages nav restore

### Completed
- **MDB-001 (prior):** Nest ops negotiation post/close — VERIFIED unit tests.
- **MDB-003:** Nest `GET /v1/projects/:id` + web Nest-first detail + BFF fallback; health `project-detail`.
- **MDB-002:** `/sitemap.xml`, `/robots.txt`, Open Graph/Twitter in locale layout; `readSiteOrigin` helper.
- **MDB-004:** Nest `GET /v1/opportunities/:id` matched provider detail + web Nest-first; health `opportunity-detail`.
- **MDB-026 (new):** Restored **Messages** in DashboardShell for customer / provider / ops / support; messages pages use correct workspace area (was hub-only → invisible in role nav); feed-style list UI.

### Commands / evidence
```text
pnpm --filter @blinkera/api exec vitest run src/opportunities src/projects src/health src/proposals
→ 4 files, 41 tests passed

pnpm exec vitest run tests/site-url.test.ts tests/workspace-area.test.ts
→ 5 passed

pnpm --filter @blinkera/web exec tsc --noEmit
→ exit 0

HTTP: GET /sitemap.xml → 200; GET /robots.txt → 200
Browser: /en/admin shows Messages in sidebar; /en/messages Conversations (ops area) + empty state honest
```

### Files (this cycle)
- Nest: `projects/*`, `opportunities/*`, `health/*`
- Web: `marketplace-api.ts`, `projects/[projectId]/page.tsx`, `opportunities/[opportunityId]/page.tsx`
- SEO: `app/sitemap.ts`, `app/robots.ts`, `lib/site-url.ts`, `[locale]/layout.tsx`
- Chats: `DashboardShell.tsx`, `workspace.ts`, `messages/page.tsx`, `messages/[id]/page.tsx`, `lib/server/workspace-area.ts`

### Discovered
- Empty conversations for ops is expected until CFM threads exist; nav visibility was the product bug.
- Next Nest gaps: recommendations list, ops overview aggregates, requirements mutations.

### Next
- See `BLINKERA_NEXT_ACTIONS.md`

---

## 2026-12-02 — Autonomous engine start + MDB-001

### Completed
- Continuity docs created; Nest negotiation post/close implemented.

---

## SOURCE: `BLINKERA_MASTER_DEVELOPMENT_BACKLOG.md`

<a id="source-blinkera-master-development-backlog-md"></a>

# Blinkera Master Development Backlog

Living inventory of real gaps. Complements [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) — does not replace it.

**Statuses:** `DISCOVERED` | `ANALYZED` | `READY` | `IN_PROGRESS` | `BLOCKED` | `IMPLEMENTED` | `TESTING` | `VERIFIED` | `REJECTED_WITH_REASON`

**Updated:** 2026-12-03

---

## Priority index (next work)

| Priority | Task IDs |
|---|---|
| Done this cycle | MDB-001, MDB-002, MDB-003, MDB-004, MDB-026 |
| P1 Nest BFF unwind | MDB-005…MDB-008 |
| P1 product workflows | MDB-010…MDB-014 **VERIFIED**; MDB-024/025 **VERIFIED** |
| Nest residual | MDB-026 provider profile Nest **VERIFIED**; CFM Nest remaining |
| P2 quality / ops | MDB-020…MDB-023; MDB-027 cancel mid-flight **VERIFIED** |
| BLOCKED external | MDB-090…MDB-093 |

---

## Tasks

### MDB-001 — Nest ops negotiation post + close writes

| Field | Value |
|---|---|
| Category | ARCHITECTURE / Nest migration |
| Description | Move ops negotiation message post and thread close from Next BFF to Nest, Nest-first with BFF fallback |
| Why | Completes negotiation write surface (open already Nest); reduces DB boundary leak on moderated commerce chat |
| Current status | **VERIFIED** (Nest unit tests 41/41 include post/close) |
| Expected result | `POST …/negotiation/messages` + `POST …/negotiation/close`; web actions prefer Nest |
| Dependencies | Existing `openNegotiation` Nest path; DB helpers |
| Priority | P0 |
| Approach | Mirror openNegotiation controller/service/marketplace-api/admin-actions pattern; bind post to proposal thread |
| Acceptance | Health lists `ops-negotiation-post` + `ops-negotiation-close`; unit tests; BFF fallback when Nest down |
| Tests | `proposals.service.test.ts`, `health.controller.test.ts` |
| Evidence | See execution log |

### MDB-002 — SEO pack (sitemap / robots / OG)

| Field | Value |
|---|---|
| Category | SEO |
| Description | Add sitemap, robots.txt, and basic Open Graph for public marketing pages |
| Why | Public discovery / share previews missing (BL-016) |
| Status | **VERIFIED** |
| Priority | P2 |
| Evidence | HTTP 200 `/sitemap.xml` + `/robots.txt`; OG in locale layout; `tests/site-url.test.ts` |
| Acceptance | `/sitemap.xml`, `/robots.txt`, OG on locale layout |

### MDB-003 — Nest `GET /v1/projects/:id`

| Field | Value |
|---|---|
| Category | ARCHITECTURE |
| Description | Buyer project detail read via Nest |
| Why | List is Nest; detail still BFF |
| Status | **IMPLEMENTED** (unit tests green; live Nest browser pending API restart) |
| Priority | P1 |
| Evidence | `projects.service.test.ts`; web Nest-first + BFF fallback; health `project-detail` |

### MDB-004 — Nest provider opportunity detail + match signals

| Field | Value |
|---|---|
| Category | ARCHITECTURE |
| Description | Provider opportunity detail from Nest (match scoring stays web-side) |
| Status | **IMPLEMENTED** (unit tests green) |
| Priority | P1 |
| Evidence | `opportunities.service.test.ts`; web Nest-first matched GET; health `opportunity-detail` |

### MDB-026 — Messages / chats missing from dashboard nav

| Field | Value |
|---|---|
| Category | UI_UX / CFM |
| Description | `/messages` existed but was dropped from DashboardShell; pages forced `area=hub` so role nav never showed Messages |
| Why | Users cannot find conversations (“الشتات”) |
| Status | **VERIFIED** |
| Priority | P0 (user-reported) |
| Approach | Restore Messages links for customer/provider/ops/support; derive shell area from org kind; feed-style index |
| Evidence | Browser `/en/admin` sidebar shows Messages; `/en/messages` loads Conversations under Operations nav |
| Tests | `tests/workspace-area.test.ts` |

### MDB-005 — Nest customer recommendations list

| Field | Value |
|---|---|
| Category | ARCHITECTURE |
| Description | `listCustomerRecommendations` off BFF |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | Nest `GET /v1/recommendations`; web Nest-first + BFF fallback on `/recommendations` and projects count |
| Evidence | Nest unit lists/rejects; health `recommendations`; marketplace-api client |
| Tests | `proposals.service.test.ts` recommendation cases; `health.controller.test.ts` |

### MDB-006 — Nest ops admin overview aggregates

| Field | Value |
|---|---|
| Category | ARCHITECTURE |
| Description | Admin desk ready-projects / recent opps / proposal counts via Nest |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | Nest `GET /v1/ops/overview` composing ready projects + recent opps + proposal total; admin page Nest-first |
| Evidence | Nest unit aggregate + forbidden; health `ops-overview` |
| Tests | `opportunities.service.test.ts` overview cases; `health.controller.test.ts` |

### MDB-007 — Nest requirements ops mutations

| Field | Value |
|---|---|
| Category | ARCHITECTURE |
| Description | Create/update/reject/cancel/clarify requirements on Nest |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | Nest `POST /v1/ops/requirements` (+ update/reject/cancel/clarify); admin-actions Nest-first |
| Evidence | requirements.service unit tests; health `ops-requirements`; web tsc |
| Tests | `requirements.service.test.ts`, `health.controller.test.ts` |

### MDB-008 — Nest provider negotiation message + buyer negotiation/agreement reads

| Field | Value |
|---|---|
| Category | ARCHITECTURE |
| Description | Remaining negotiation/agreement BFF paths |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | Nest provider post + `GET /v1/negotiations` (+ detail) + `GET /v1/agreements`; Nest-first pages/actions |
| Evidence | negotiations + proposals unit tests; health flags; web Nest-first |
| Tests | `negotiations.service.test.ts`, provider post cases in `proposals.service.test.ts` |

### MDB-009 — Nest customer negotiation message post

| Field | Value |
|---|---|
| Category | ARCHITECTURE |
| Description | Buyer negotiation message post via Nest |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | `POST /v1/negotiations/:threadId/messages`; Nest-first negotiation-actions |
| Evidence | negotiations.service unit tests; health `customer-negotiation-post` |
| Tests | `negotiations.service.test.ts` |

### MDB-010 — Clarification thread depth (BL-015)

| Field | Value |
|---|---|
| Category | PRODUCT |
| Description | Multi-message clarification per requirement |
| Status | **VERIFIED** |
| Priority | P2 |
| Why | Request/answer only overwrote single fields |
| Approach | `requirement_clarification_messages` table + backfill; append on ask/answer; buyer + ops thread UI |
| Evidence | Migration `0029` applied locally; ask→answer→follow-up keeps 3 messages |
| Tests | `tests/clarification-threads.integration.test.ts` (1/1); author-kind unit |

### MDB-011 — Residual EN seed / analysis template localization

| Field | Value |
|---|---|
| Category | I18N |
| Description | Seed org display names + analysis templates still EN in AR UI |
| Status | **VERIFIED** (partial honesty: category catalog titles remain EN) |
| Priority | P2 |
| Approach | Bilingual demo seed names; deterministic analysis `locale: 'ar'` templates; wire `getLocale()` into submit analysis |
| Evidence | AR unit test; seed script bilingual names |
| Tests | `tests/projects.test.ts` Arabic deterministic case |
| Residual | Category catalog labels + OpenAI/Python NLP copy still EN; re-seed needed for existing DB demo orgs |

### MDB-012 — Proposal expiration + withdrawal-after-select edge cases

| Field | Value |
|---|---|
| Category | PRODUCT |
| Description | Define and enforce expiry; handle provider withdraw after shortlist/selection |
| Status | **VERIFIED** |
| Priority | P1 |
| Why | Serious marketplace edge cases undocumented in product flows |
| Approach | `expired` status + `expiresAt` (30d on submit); on-read `expireDueProposals`; shortlisted→withdrawn allowed; accepted still locked |
| Evidence | Domain unit + PGlite integration (expiry + shortlist withdraw); EN/AR expired label |
| Tests | `tests/proposals.test.ts`, `tests/proposal-expiry.integration.test.ts` |
| Note | Live `db:migrate` for 0030 blocked when local Postgres is down; PGlite applies 0030 in tests |

### MDB-013 — Buyer requirement change after opportunity publish

| Field | Value |
|---|---|
| Category | PRODUCT |
| Description | Policy + UX when buyer changes needs after live posts |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | Brief edits already locked after approved/active; explicit change-request UX; freeze requirement field edits when opportunity linked |
| Evidence | Domain helpers + project detail notice + EN/AR copy |
| Tests | `tests/projects.test.ts` MDB-013 case |

### MDB-014 — All proposals rejected / empty shortlist recovery

| Field | Value |
|---|---|
| Category | PRODUCT |
| Description | Ops + buyer recovery path when no viable proposals |
| Status | **VERIFIED** |
| Priority | P2 |
| Approach | `needsProposalRecovery` + ops opportunity recovery banner; buyer recommendations empty recovery strip + clarifications/support links |
| Evidence | Domain tests; admin opportunity detail; EN/AR recommendations emptyRecovery |
| Tests | `tests/proposals.test.ts` MDB-014 case |

### MDB-020 — Platform admin write surface

| Field | Value |
|---|---|
| Category | ADMIN |
| Description | Category/user mutations beyond read-only `/admin/platform` |
| Status | **VERIFIED** (staff role writes; taxonomy remains seed/migration) |
| Priority | P2 |
| Approach | Platform owner updates staff seat roles via `updatePlatformMemberRole`; last-owner demotion blocked; categories stay non-writable |
| Evidence | `/admin/platform` role forms; EN/AR copy |
| Tests | `tests/membership.integration.test.ts` MDB-020 case |

### MDB-021 — Lighthouse baseline (BL-020)

| Field | Value |
|---|---|
| Category | PERFORMANCE |
| Description | Record Lighthouse scores honestly |
| Status | **READY** |
| Priority | P3 |

### MDB-022 — Hydration re-verify LanguageSwitcher / dashboards

| Field | Value |
|---|---|
| Category | BUG |
| Description | Occasional Next hydration overlay still reported in browser sessions |
| Status | **ANALYZED** (LanguageSwitcher looks SSR-safe; DashboardNav deferred) |
| Priority | P2 |
| Acceptance | No issues overlay on `/account` `/admin` EN+AR reload |

### MDB-023 — PE-10 load / RTL / docs closure

| Field | Value |
|---|---|
| Category | QA |
| Description | Finish Provider Ecosystem PE-10 testing/docs |
| Status | **IN_PROGRESS** (per master execution) |
| Priority | P2 |

### MDB-024 — Inactive provider lifecycle

| Field | Value |
|---|---|
| Category | PRODUCT |
| Description | What happens to matches/proposals when provider delists or goes inactive |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | Delist (listed→draft) withdraws open proposals, marks matches withdrawn, notifies buyers (`proposal_withdrawn`); accepted/commerce preserved |
| Evidence | Domain helpers; `transitionProviderProfile` side effects; provider unlist warning EN/AR |
| Tests | `tests/projects.test.ts` MDB-024; `tests/provider-delist.integration.test.ts` |
| Migrations | `0031_proposal_withdrawn_notification` (apply when Postgres up; PGlite OK in tests) |

### MDB-025 — Org last-admin loss / ownership transfer

| Field | Value |
|---|---|
| Category | SECURITY / PRODUCT |
| Description | Prevent orphan orgs; transfer path |
| Status | **VERIFIED** |
| Priority | P1 |
| Approach | Domain guards; DB remove/transfer; account members UI with last-owner block + ownership transfer |
| Evidence | `/account` members list; flash keys EN/AR |
| Tests | `tests/membership.test.ts`; `tests/membership.integration.test.ts` |

### MDB-026 — Nest provider profile read/save/transition

| Field | Value |
|---|---|
| Category | ARCHITECTURE / Nest migration |
| Description | Nest-first provider profile writes with BFF fallback |
| Status | **VERIFIED** |
| Priority | P1 |
| Evidence | Nest `GET/POST /v1/provider/profile` + `POST …/transition`; health flags; marketplace-api + workspace-actions Nest-first |
| Tests | `backend/src/providers/providers.service.test.ts`; health controller |

### MDB-027 — Mid-flight commerce transaction cancel

| Field | Value |
|---|---|
| Category | FINANCE / PRODUCT |
| Description | Cancelling a transaction cancels open milestones; paid milestones untouched |
| Status | **VERIFIED** |
| Priority | P1 |
| Evidence | Domain helpers; `transitionCommerceTransaction` side effects; finance UI cancel statuses + hint |
| Tests | `tests/cfm-support-payments.test.ts` cancel cases |

### MDB-090 — Paymob production (MPP-7 / BL-013)

| Field | Value |
|---|---|
| Category | FINANCE |
| Status | **BLOCKED** — credentials / legal |
| Priority | P0 when unblocked |

### MDB-091 — Production email provider

| Field | Value |
|---|---|
| Category | OPS |
| Status | **BLOCKED** |
| Priority | P1 when unblocked |

### MDB-092 — Production object store (S3)

| Field | Value |
|---|---|
| Category | INFRA |
| Status | **BLOCKED** (local FS store works) |
| Priority | P2 |

### MDB-093 — Synthetic large-scale dataset in isolated env

| Field | Value |
|---|---|
| Category | QA |
| Status | **BLOCKED** for prod; seed path exists with explicit flag |
| Priority | P3 |

---

## Discovery notes (not yet taskized)

- Dual webhook delivery for payments (idempotency largely in CFM; re-audit).
- AI provider outage UX beyond labeled fallbacks (observability dashboard).
- Multi-provider project milestone UX depth.
- Rate limiting on public auth + AI endpoints audit.
- Accessibility beyond smoke axe (desk forms).

Keep adding IDs as audits find real gaps. Never invent filler.

---

## SOURCE: `BLINKERA_IMPROVEMENT_BACKLOG.md`

<a id="source-blinkera-improvement-backlog-md"></a>

# Blinkera Improvement Backlog

**Audit date:** 2026-12-02  
**Status values:** `OPEN` | `READY` | `BLOCKED` | `DONE`

Each item awaits approval before broad implementation.

| ID | Title | Category | Severity | Role | Route | Description | Evidence | Recommended solution | Dependencies | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| BL-001 | Fix React hydration errors | BUG | P1 | All | `/admin`, `/projects`, SiteHeader | Dev overlays block clicks and signal instability | Browser issue overlay citing files | Remove SSR/client divergent rendering | None | Zero hydration warnings on desk + projects + header | DONE |
| BL-002 | Finish DashboardShell unification | UI_UX | P1 | Ops/Provider | `/admin/proposals/[id]`, `/ops` | Dual shells confuse navigation | Code AuthShell remaining | Migrate leftover pages to DashboardShell | BL-001 helpful | No marketplace AuthShell for signed-in roles | DONE |
| BL-003 | Desktop sidebar always visible | UI_UX | P2 | All auth | DashboardShell | Nav hidden behind Menu on desktop | Snapshots show Menu | CSS breakpoint: sidebar ≥768px | BL-002 | Nested nav discoverable without Menu | DONE |
| BL-004 | Auto-select sole organization | INCOMPLETE_FEATURE | P2 | Provider/Buyer | `/account`, deep links | Users with one membership forced through hub/create | provider1 redirect to create company | On login, activate sole org | Session cookie helpers | Deep links open inbox without hub step | DONE |
| BL-005 | Constrain NLP requirement packs | AI_QUALITY | P1 | Buyer/Ops | analysis | Packs invent construction/manufacturing for software | 10 NLP scenarios | Confidence threshold + category allowlists + retrain | NLP service | Software brief ≤3 relevant needs | DONE |
| BL-006 | Sync homepage AI honesty | AI_QUALITY | P2 | Public | `/` | Says deterministic-only while NLP live | Home copy vs NLP health | Render honesty from configured provider | Config | Copy matches runtime adapter | DONE |
| BL-007 | Remove ops password from `/ops` HTML | SECURITY | P2 | Ops | `/ops` | Non-prod pages show staff password | Browser denial page | Show seed command only | None | No password string in DOM | DONE |
| BL-008 | Nest auth+DB readiness | ARCHITECTURE | P1 | Platform | Nest `/health` | API reports auth disabled / DB missing | Health JSON | Wire session guard + DB or keep Nest private | Migration plan | Health shows auth ready + DB ok in local | DONE |
| BL-009 | Cross-tenant IDOR test suite | SECURITY | P1 | All | APIs/actions | Systematic IDOR not proven | Code review gap | Vitest cases swapping org IDs | Test DB | Foreign IDs → forbidden/not_found | DONE |
| BL-010 | Ops desk IA / pagination | UI_UX | P2 | Ops | `/admin` | Unpaged dense lists | Large snapshots | Filters, pack grouping, paging | None | Desk usable with 100+ posts | **DONE (CIP-4)** |
| BL-011 | Complete shortlist → buyer recommendations E2E | INCOMPLETE_FEATURE | P1 | Ops/Buyer | `/admin/proposals/[id]`, `/recommendations` | buyer1 had 0 recommendations | Browser metrics | Seeded smoke path + UI clarity | Proposals | Buyer sees shortlisted offers after ops action | DONE |
| BL-012 | Playwright smoke suite | MISSING_FEATURE | P2 | QA | critical routes | No browser automation in CI | Repo inventory | Add Playwright + 5 smokes | CI | PR fails if smoke fails | **DONE** (public + gated discovery; `pnpm test:e2e`) |
| BL-013 | Payment adapter (honest) | MISSING_FEATURE | P2 | Commercial | agreements/commerce | No collection; must not fake | Docs + code | Integrate later with explicit states | Legal/compliance | Never claim paid without provider | OPEN |
| BL-014 | Platform admin console | MISSING_FEATURE | P2 | Admin | N/A | Users/roles/categories/audit UIs missing | Route inventory | New admin module phased | Nest/authz | Manage categories/users without SQL | **DONE** (read-only `/admin/platform`; writes deferred) |
| BL-015 | Clarification thread depth | INCOMPLETE_FEATURE | P3 | Buyer/Ops | `/clarifications` | Request/answer only | Code | Threaded clarification UX | Requirements | Multi-message clarification per need | OPEN |
| BL-016 | SEO pack | SEO | P3 | Public | sitewide | No sitemap/robots/OG | Code search | Add metadata routes | None | Basic SEO assets present | OPEN |
| BL-017 | axe accessibility pass | ACCESSIBILITY | P3 | All | critical flows | No automated a11y scan | Audit limits | Integrate axe in Playwright | BL-012 | No critical axe violations on smoke pages | **DONE** (home/login/how-it-works EN+AR; contrast fix) |
| BL-018 | Gate `/dev/email` (session required) | SECURITY | P1 | Dev | `/dev/email` | Unauthenticated outbox exposes verify/reset links when flag on | Code: no session check; security audit P1 | Require platform staff session; hard 404 when flag off | None | Unauthenticated GET → 404/401; no tokens in HTML for anonymous | DONE |
| BL-021 | Enforce org kind in authorizeOrganizationAction | SECURITY | P2 | All | server actions | Kind only enforced in layouts, not DB authorize helper | `access.ts` + security audit | Pass expected kind into authorize; reject mismatch | None | Provider org cannot create customer projects via action | DONE |
| BL-022 | Fix OpenAI requirement-pack labeling | AI_QUALITY | P2 | Buyer/Ops | analysis | Deterministic packs grafted under `adapter: openai` | `ai/src/project-analysis.ts` | Prompt+Zod packs or set fallbackReason/dual adapter | OpenAI key optional | Stored analysis never implies model-authored packs unless true | DONE |
| BL-023 | Remove NLP confidence floor ≥35 | AI_QUALITY | P2 | Buyer/Ops | NLP | Requirement confidence inflated vs ~10% proba | `ai/python` model pipeline | Store/display raw confidence; threshold emission | BL-005 | UI shows true model confidence | DONE |
| BL-024 | Restore or delete `/providers` directory | BUG | P3 | Public | `/providers` | Route redirects to account; directory dead | Route inventory | Implement listed directory or remove route | None | No dead redirect masquerading as feature | DONE |
| BL-025 | Wire member invite UI | MISSING_FEATURE | P3 | Org owner | account/org | `inviteMemberAction` unused | Grep auth-actions | Invite form + Better Auth + `member:invite` | BL-021 helpful | Owner invites member end-to-end | DONE |
| BL-019 | Softa match regression test | BUG | P2 | Provider | `/opportunities` | Empty inbox when listed after publish | Softa history + DB 24 matches | Keep sync-on-list + test | Matching | Listed Softa always sees software matches | DONE |
| BL-020 | Lighthouse baseline | PERFORMANCE | P3 | Public | `/` | Scores unknown | Not run | Run Lighthouse; record honestly | Staging | Scores documented with env notes | OPEN |
| BL-026 | Gate sandbox payment auto-confirm | SECURITY | P0 | Finance | payment actions | Create sandbox intent then auto webhook-succeeds | Auth audit 2026-12-02 | Require explicit non-prod flag; no silent success | CFM payments | Cannot mark paid without gated sandbox path | DONE |
| BL-027 | Elevate BFF role checks on mutations | SECURITY | P0 | All | server actions | Many actions only require session | Auth audit | Match page guards before DB authorize | workspace-guard | Forbidden roles never reach DB mutation | DONE |
| BL-028 | Role-aware staff nav + finance unlock UI | UI_UX | P1 | Finance/CEO | DashboardShell, `/finance` | Ops links shown to non-ops; unlock UI needs ops permission | Auth audit | Filter nav by permission; hide unlock for finance-only | BL-027 | Finance never sees ops-only destinations | DONE |
| BL-029 | Finance/support invite + seed seats | INCOMPLETE_FEATURE | P1 | Platform | invites/seed | Roles exist; no provision path | Auth audit | Extend invite contract + seed | Auth contracts | Finance/support seats creatable | DONE |
| BL-030 | Unwind database→AI + Next→DB BFF | ARCHITECTURE | P1 | Platform | database/ai, frontend BFF | Boundary inversion; Nest thin | Architecture audit | Orchestrate AI via backend/worker; migrate one Nest domain | ADR 0010 | One read domain served by Nest with authz | **PARTIAL** (Nest projects read DONE; **DB→AI cleared**; other Nest domains still on BFF) |

## Suggested implementation phases (await approval)

1. **Stabilize:** BL-001, BL-002, BL-003, BL-007, **BL-018 (P1)**  
2. **Trust & AI:** BL-005, BL-006, BL-019, BL-022, BL-023  
3. **Security & architecture:** BL-008, BL-009, BL-012, BL-021  
4. **Brokerage completion:** BL-004, BL-010, BL-011, BL-015, BL-024, BL-025  
5. **Growth:** BL-013, BL-014, BL-016, BL-017, BL-020

---

## SOURCE: `BLINKERA_CURRENT_STATE_AUDIT.md`

<a id="source-blinkera-current-state-audit-md"></a>

# BLINKERA — CURRENT STATE AUDIT

**Audit type:** Read-only inventory (no application source modifications by this audit).  
**Audit date:** 2026-12-02  
**Workspace:** `D:\Blinkera`  
**Primary evidence sources:** Code inspection, schema/migrations, package manifests, ADRs, master execution / RTM / feature matrix (cross-checked; older inventory docs treated as stale where they conflict with code), vitest execution this session.  
**Report file:** `BLINKERA_CURRENT_STATE_AUDIT.md` (sole file created by this audit).

**Evidence legend used below:**  
- **CODE** — verified by reading source  
- **TEST** — verified by executing tests this session  
- **DOCS** — claimed in project docs; treated as secondary unless matched by CODE/TEST  
- **BROWSER** — prior browser audits / not re-executed for every route this session  
- **NOT VERIFIED** — could not confirm in this pass

---

## 1. Executive Summary

Blinkera is a **working local modular-monolith prototype** of an AI-assisted B2B managed marketplace / business brokerage: buyers describe goals → AI (or labeled deterministic adapters) decompose needs → ops reviews and publishes per-requirement opportunities → providers match and propose → ops evaluate/shortlist → commercial records, commissions, sandbox payments, support, and CEO intelligence exist in code.

**What currently exists and largely works (CODE + TEST):**
- Next.js 16 locale app (`en`/`ar`) with **69** `page.tsx` routes under `frontend/src/app/[locale]`.
- Better Auth email/password + organization plugin; Drizzle/Postgres schema (**78** tables); domain RBAC in `@blinkera/domain`.
- End-to-end marketplace spine: projects → analysis → requirements → opportunities → matches → proposals → evaluations/shortlists → negotiations/agreements → CFM conversations/tickets/transactions/milestones/ledger/payouts/disputes.
- AI package with adapters `deterministic_dev` | `openai` | `python_nlp`, discovery/blueprint, golden suite; worker queues (BullMQ) for catalog + AI runs.
- NestJS API thin but real: `/health`, `/v1/me`, **`GET /v1/projects`** (partial marketplace migration); most marketplace mutations still **Next server actions → `@blinkera/database`**.

**What actually works under verification this session:**
- Root vitest: **36 files / 116 tests passed**.  
- Nest API vitest: **3 files / 7 tests passed**.  
- Broader production readiness (live Paymob, full Nest ownership, Playwright, SEO pack, production email) is **not** present.

**Biggest technical problems:**
1. **Architecture residual:** Most marketplace domains still on Next BFF → DB (ADR 0010 / BL-030 partial). Nest is not the system of record for writes.
2. **Payments:** Only **sandbox** provider is enabled; Paymob is explicitly `not_configured` (`packages/domain/src/payments.ts`, `database/src/payments.ts`).
3. **AI honesty / quality:** Default/fallback paths are deterministic; OpenAI/NLP optional; marketing/docs historically drifted from runtime (many honesty fixes marked DONE in backlog; live OpenAI key path **NOT VERIFIED** this session).
4. **Inventory doc drift:** `ROUTE_INVENTORY.md` still says ~35 pages / Nest health-only; code has 69 pages + projects API — teams must trust **code + this audit**, not stale inventories alone.

**Biggest product problems:**
- No live payment collection / escrow / licensed settlement.
- No full platform-admin console for users/categories (BL-014 / RT-18).
- Provider type-specific structured attributes beyond generic profile + type FK remain shallow vs vision (factories/logistics/legal/etc.).
- Multi-provider program orchestration across a single business goal is ops-manual (multi-requirement exists; program-level UX incomplete).

**Biggest design problems:**
- Authenticated UX still denser “ops console” than premium B2B brokerage (forms-heavy; sparse Commerce-like density historically complained about).
- Prior UI audits cited hydration overlays and shell inconsistency; backlog marks BL-001/002/003 DONE — **full visual re-pass not done this session** (BROWSER limited).
- SEO pack missing (sitemap/robots/OG) — BL-016 OPEN.

**Most important risks:**
- Shipping Nest publicly without completing domain migration → dual authz paths.
- Enabling sandbox auto-confirm or Paymob stubs incorrectly → false payment success.
- Treating deterministic/OpenAI-grafted packs as “AI complete.”
- Relying on stale FEATURE_MATRIX / ROUTE_INVENTORY for planning.

---

## 2. Technology and Repository Inventory

| Area | Actual |
|---|---|
| Package manager | `pnpm@10.26.2` (workspace) |
| Language | TypeScript 5.9.3 (strict monorepo); Python for NLP service |
| Frontend | Next.js **16.4.5**, React **19.3.1**, `next-intl` **4.16.2**, Tailwind PostCSS 4.x |
| Backend API | NestJS **11.2.12** (`@blinkera/api`) |
| Database | PostgreSQL 18 (docker-compose); Drizzle ORM **0.45.4**; migrations `0000`–`0028` |
| Auth | Better Auth **1.7.18** (`packages/auth`, used by web + DB adapter) |
| Domain | `@blinkera/domain` (pure TS + Zod) |
| Contracts | `@blinkera/contracts` |
| Config | `@blinkera/config` |
| AI TS | `@blinkera/ai` (Zod 4) |
| AI Python | FastAPI/uvicorn under `ai/python` (docker service `nlp` port 8100) |
| Worker | `@blinkera/worker` + BullMQ + Redis 8 |
| Tests | Vitest **5.1.0**; PGlite for isolated DB tests |
| CI | `.github/workflows/ci.yml` — migrate, seed, `pnpm check`, worker smoke, `pnpm audit` |
| Deploy | `vercel.json` builds `@blinkera/web` only |
| Compose | `docker-compose.yml`: postgres, redis, nlp |

**Workspace packages (`pnpm-workspace`):** `frontend`, `backend`, `ai`, `database`, `packages/{auth,config,contracts,domain,worker}`.

**Env var names only (from `.env.example`, values not disclosed):**  
`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `REDIS_URL`, `DATABASE_URL`, `API_PORT`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `EMAIL_DELIVERY`, `BLINKERA_DEV_EMAIL_OUTBOX`, `BLINKERA_SANDBOX_AUTO_CONFIRM`, `BLINKERA_AI_PROVIDER`, `BLINKERA_AI_MODEL`, `BLINKERA_NLP_URL`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, optional `BLINKERA_API_BASE_URL`.

**Important dependencies:** `better-auth`, `drizzle-orm`, `postgres`, `zod`, `next`, `nestjs/*`, BullMQ (worker), no live Paymob SDK integration found beyond stub capabilities.

**Entry points:**
- Web: `frontend` Next app (`pnpm dev`)
- API: `backend` Nest (`pnpm dev:api`, default port 3001)
- Worker: `pnpm worker`
- NLP: `pnpm nlp:dev` / compose `nlp`
- DB: `pnpm db:migrate`, `db:seed*`

---

## 3. Actual System Architecture

### 3.1 As-built (verified)

```mermaid
flowchart LR
  Browser["Browser EN/AR"] --> Next["Next.js @blinkera/web"]
  Next -->|Better Auth cookies| Auth["packages/auth + Better Auth"]
  Next -->|most marketplace reads/writes| DBPkg["@blinkera/database Drizzle"]
  Next -->|AI orchestration| AI["@blinkera/ai"]
  Next -->|optional migrated reads| Nest["Nest @blinkera/api"]
  Nest --> Auth
  Nest --> DBPkg
  AI -->|optional| OpenAI["OpenAI Chat Completions"]
  AI -->|optional| NLP["ai/python FastAPI :8100"]
  Worker["@blinkera/worker BullMQ"] --> Redis[(Redis)]
  Worker --> DBPkg
  Worker --> AI
  DBPkg --> PG[(PostgreSQL)]
  Auth --> PG
```

**Actual communication pattern (CODE):**
1. User hits locale routes; middleware handles locale + some discovery handoff cookies.
2. Server Components / Server Actions call `database/src/*` repositories which call `authorizeOrganizationAction` / `authorizePlatformAction` (`database/src/access.ts`).
3. AI is invoked from web/worker (not from database package — RT-27 / BL-030 residual cleared: `@blinkera/ai` removed from database deps — DOCS+CODE).
4. Nest serves health, session `me`, and **projects list** with BFF fallback in web (`listProjectsViaMarketplaceApi`).

**Intended vs actual:** SYSTEM_DESIGN / ADR 0004 target Frontend→Nest→(AI,DB). **Actual:** hybrid; Nest partial; BFF dominant.

### 3.2 Request lifecycle (marketplace mutation)

```mermaid
sequenceDiagram
  participant U as User
  participant P as Next page/action
  participant A as Auth session
  participant D as database repo
  participant Dom as domain rules
  participant PG as Postgres
  U->>P: Form POST / server action
  P->>A: getSession / active org
  P->>D: mutateX(...)
  D->>D: authorize*Action
  D->>Dom: canTransition* / Zod
  D->>PG: Drizzle transaction
  P-->>U: redirect + flash / revalidate
```

---

## 4. Complete Route Inventory

Locale prefix: `/[locale]` where locale ∈ `{en,ar}`. **69** page modules found (Glob, 2026-12-02). Status uses §D vocabulary. Evidence: **CODE** unless noted.

| Route | Audience | Status | Notes |
|---|---|---|---|
| `/` | Public | IMPLEMENTED_NOT_FULLY_VERIFIED | Marketing homepage; i18n |
| `/how-it-works` | Public | VERIFIED_COMPLETE | CIP-2 |
| `/for-buyers` | Public | VERIFIED_COMPLETE | Static+i18n |
| `/for-providers` | Public | VERIFIED_COMPLETE | Static+i18n |
| `/about` | Public | VERIFIED_COMPLETE | |
| `/contact` | Public | VERIFIED_COMPLETE | Honest; no fake mailer |
| `/faq` | Public | VERIFIED_COMPLETE | |
| `/terms` | Public | PARTIALLY_IMPLEMENTED | Draft legal |
| `/privacy` | Public | PARTIALLY_IMPLEMENTED | Draft legal |
| `/start` | Public | PARTIALLY_IMPLEMENTED | Guided path; deep E2E limited |
| `/intake` | Mixed | PARTIALLY_IMPLEMENTED | Intake entry exists |
| `/login` | Auth | IMPLEMENTED_NOT_FULLY_VERIFIED | Better Auth; prior browser OK |
| `/register` | Auth | IMPLEMENTED_NOT_FULLY_VERIFIED | |
| `/register/check-email` | Auth | PARTIALLY_IMPLEMENTED | Prompt surface |
| `/join` | Auth | VERIFIED_COMPLETE | Buyer/provider intent |
| `/account/password` | Auth | IMPLEMENTED_NOT_FULLY_VERIFIED | Reset request |
| `/account/password/reset` | Auth | IMPLEMENTED_NOT_FULLY_VERIFIED | Token set |
| `/account` | Hub | VERIFIED_COMPLETE | Org switch / role entry |
| `/account/profile` | User | PARTIALLY_IMPLEMENTED | Profile settings |
| `/account/preferences` | User | PARTIALLY_IMPLEMENTED | Notification prefs |
| `/account/finance` | Buyer/Provider | PARTIALLY_IMPLEMENTED | Self finance hub |
| `/account/password*` | Auth | see above | |
| `/organizations/new` | Buyer/Provider | VERIFIED_COMPLETE | Create org + kind |
| `/organizations/invitations/[invitationId]` | Invitee | IMPLEMENTED_NOT_FULLY_VERIFIED | Accept invite |
| `/notifications` | Auth | PARTIALLY_IMPLEMENTED | In-app; tests exist |
| `/dev/email` | Dev | PARTIALLY_IMPLEMENTED | Outbox; gated (BL-018 DONE claimed) |
| `/discover` | Buyer | VERIFIED_COMPLETE | AI discovery start |
| `/discover/[sessionId]` | Buyer | VERIFIED_COMPLETE | Turns / completeness |
| `/discover/[sessionId]/blueprint` | Buyer | VERIFIED_COMPLETE | Blueprint versions |
| `/projects` | Buyer | VERIFIED_COMPLETE | Nest-served list path + BFF fallback |
| `/projects/new` | Buyer | VERIFIED_COMPLETE | Incl. blueprint handoff |
| `/projects/[projectId]` | Buyer | VERIFIED_COMPLETE | Analysis + requirements |
| `/projects/[projectId]/edit` | Buyer | PARTIALLY_IMPLEMENTED | Draft edit |
| `/clarifications` | Buyer | PARTIALLY_IMPLEMENTED | Answer ops requests |
| `/recommendations` | Buyer | PARTIALLY_IMPLEMENTED | Shortlisted offers |
| `/negotiations` | Buyer/Prov | PARTIALLY_IMPLEMENTED | List |
| `/negotiations/[threadId]` | Parties | PARTIALLY_IMPLEMENTED | Thread |
| `/agreements` | Parties | PARTIALLY_IMPLEMENTED | Recorded agreements |
| `/messages` | Auth | PARTIALLY_IMPLEMENTED | CFM inbox |
| `/messages/[conversationId]` | Auth | PARTIALLY_IMPLEMENTED | Chat |
| `/support` | Auth | PARTIALLY_IMPLEMENTED | Tickets list |
| `/support/new` | Auth | PARTIALLY_IMPLEMENTED | Create ticket |
| `/support/[ticketId]` | Auth | PARTIALLY_IMPLEMENTED | Detail |
| `/disputes/[disputeId]` | Auth/Ops | PARTIALLY_IMPLEMENTED | Dispute workflow |
| `/transactions/[transactionId]` | Parties/Finance | PARTIALLY_IMPLEMENTED | Sandbox payments UI |
| `/providers` | Auth directory | IMPLEMENTED_NOT_FULLY_VERIFIED | Restored BL-024 |
| `/providers/[slug]` | Public/Auth | PARTIALLY_IMPLEMENTED | Public profile |
| `/provider` | Provider | VERIFIED_COMPLETE | Profile editor |
| `/provider/onboarding` | Provider | VERIFIED_COMPLETE | Progressive wizard |
| `/provider/overview` | Provider | PARTIALLY_IMPLEMENTED | Workspace overview |
| `/provider/portfolio` | Provider | PARTIALLY_IMPLEMENTED | Portfolio CRUD |
| `/provider/documents` | Provider | PARTIALLY_IMPLEMENTED | Verification docs |
| `/provider/recommendations` | Provider | PARTIALLY_IMPLEMENTED | Labeled AI rankings |
| `/opportunities` | Provider | VERIFIED_COMPLETE | Match inbox |
| `/opportunities/[opportunityId]` | Provider | VERIFIED_COMPLETE | Brief + draft |
| `/proposals` | Provider | VERIFIED_COMPLETE | List |
| `/proposals/[proposalId]` | Provider | VERIFIED_COMPLETE | Detail/submit/assist |
| `/ops` | Staff gate | VERIFIED_COMPLETE | Portal gate |
| `/ops/inbox` | Support/Ops | PARTIALLY_IMPLEMENTED | Ticket inbox |
| `/ops/audit` | Ops/Finance | PARTIALLY_IMPLEMENTED | Commercial audit |
| `/admin` | Ops | VERIFIED_COMPLETE | Review desk |
| `/admin/opportunities` | Ops | VERIFIED_COMPLETE | Filter+page CIP-4 |
| `/admin/opportunities/[opportunityId]` | Ops | VERIFIED_COMPLETE | Prepare/publish |
| `/admin/proposals` | Ops | VERIFIED_COMPLETE | Filter+page |
| `/admin/proposals/[proposalId]` | Ops | VERIFIED_COMPLETE | Eval/shortlist |
| `/admin/commerce` | Ops/Finance | PARTIALLY_IMPLEMENTED | Policies desk |
| `/admin/verification` | Ops | PARTIALLY_IMPLEMENTED | Provider verify |
| `/finance` | Finance | PARTIALLY_IMPLEMENTED | Finance desk |
| `/finance/policies/[policyId]` | Finance | PARTIALLY_IMPLEMENTED | Immutable versions |
| `/blinkera-ceo` | CEO | PARTIALLY_IMPLEMENTED | Live SQL + insights; no invented GMV forecasts |
| Help Center standalone | — | NOT_IMPLEMENTED | FAQ covers basics only |
| Category/Industry marketing pages | — | NOT_IMPLEMENTED | No dedicated taxonomy marketing routes |
| Sitemap/robots | — | NOT_IMPLEMENTED | BL-016 |

**Nest HTTP (not Next):**
| Endpoint | Status |
|---|---|
| `GET /health` | IMPLEMENTED_NOT_FULLY_VERIFIED (env-dependent readiness) |
| `GET /v1/me` | IMPLEMENTED_NOT_FULLY_VERIFIED |
| `GET /v1/projects` | VERIFIED_COMPLETE (unit tests + CIP-5 docs) |

**Python NLP:** `GET /health`, `POST /v1/analyze/project`, `POST /v1/admin/retrain` — CODE present; live NLP **NOT VERIFIED** this session.

---

## 5. Complete Feature Inventory

| ID | Feature | Status |
|---|---|---|
| AUTH-01 | Register / login / logout / session cookies | IMPLEMENTED_NOT_FULLY_VERIFIED |
| AUTH-02 | Email verification + password reset | PARTIALLY_IMPLEMENTED |
| AUTH-03 | Org create / active org / invitations | VERIFIED_COMPLETE (invite UI BL-025) |
| AUTHZ-01 | Org + platform RBAC | VERIFIED_COMPLETE (domain + DB authorize) |
| PUB-01 | Marketing/legal pages | PARTIALLY_IMPLEMENTED |
| BUY-01 | Projects CRUD + submit to ops | VERIFIED_COMPLETE |
| BUY-02 | AI analysis + requirement packs | PARTIALLY_IMPLEMENTED (adapters; quality varies) |
| BUY-03 | Discovery → blueprint → project | VERIFIED_COMPLETE (CIP-3) |
| BUY-04 | Clarifications | PARTIALLY_IMPLEMENTED |
| BUY-05 | Recommendations | PARTIALLY_IMPLEMENTED |
| PROV-01 | Profile / onboarding / types | VERIFIED_COMPLETE |
| PROV-02 | Portfolio / docs / work history | PARTIALLY_IMPLEMENTED |
| PROV-03 | Matching + opportunities inbox | VERIFIED_COMPLETE |
| PROV-04 | Proposals draft/submit/withdraw | VERIFIED_COMPLETE |
| PROV-05 | Provider AI recommendations | MOCKED_OR_HARDCODED / labeled hybrid (deterministic_dev primary) |
| OPS-01 | Project/opportunity/proposal desks | VERIFIED_COMPLETE |
| OPS-02 | Publish + match sync | VERIFIED_COMPLETE |
| OPS-03 | Evaluate + shortlist | VERIFIED_COMPLETE |
| OPS-04 | Verification queue | PARTIALLY_IMPLEMENTED |
| AI-01 | Project analysis adapters | PARTIALLY_IMPLEMENTED |
| AI-02 | Discovery / blueprint | PARTIALLY_IMPLEMENTED |
| AI-03 | Proposal evaluation | PARTIALLY_IMPLEMENTED (det + optional OpenAI) |
| AI-04 | Golden eval suite | VERIFIED_COMPLETE (AI-10) |
| AI-05 | CEO generative insights | PARTIALLY_IMPLEMENTED (interpretive on live counts) |
| CFM-01 | Conversations + unlock | PARTIALLY_IMPLEMENTED |
| CFM-02 | Support tickets + SLA tables | PARTIALLY_IMPLEMENTED |
| CFM-03 | Transactions + milestones | PARTIALLY_IMPLEMENTED |
| CFM-04 | Progressive commissions | VERIFIED_COMPLETE (domain+UI+tests) |
| CFM-05 | Sandbox payments | PARTIALLY_IMPLEMENTED |
| CFM-06 | Paymob live payments | NOT_IMPLEMENTED (`not_configured`) |
| CFM-07 | Payouts / refunds / reconciliation | PARTIALLY_IMPLEMENTED |
| CFM-08 | Disputes | PARTIALLY_IMPLEMENTED |
| CEO-01 | Intelligence dashboard | PARTIALLY_IMPLEMENTED (real SQL; no fake forecasts) |
| ADMIN-01 | Platform user/category console | NOT_IMPLEMENTED |
| NEST-01 | Full marketplace API | ARCHITECTURALLY_INCORRECT / PARTIAL (projects only) |
| WORKER-01 | BullMQ jobs | PARTIALLY_IMPLEMENTED |
| SEO-01 | Sitemap/robots/OG | NOT_IMPLEMENTED |
| QA-01 | Playwright / axe | NOT_IMPLEMENTED |
| STORAGE-01 | Durable product file store | NOT_IMPLEMENTED / PARTIAL (attachment metadata; ACL paths) |

---

## 6. Detailed Implemented Features

### 6.1 Public website
Marketing routes under `frontend/src/app/[locale]/{page,how-it-works,for-buyers,for-providers,about,contact,faq,terms,privacy}/page.tsx` with `next-intl` messages (`frontend/messages/en.json`, `ar.json`). Contact does not claim outbound mailer. Legal pages labeled draft. **SEO:** layout metadata titles exist; sitemap/robots/OG pack missing (CODE). Favicon: standard Next public assets if present — full asset audit **NOT VERIFIED** beyond route inventory.

### 6.2 Authentication lifecycle
1. Better Auth configured via `packages/auth` (`create-auth.ts`) with organization plugin.  
2. Credentials stored in `user` / `account` / `session` / `verification` tables.  
3. Login/register pages call Better Auth client/server APIs.  
4. Email delivery mode `EMAIL_DELIVERY=outbox` stores `email_messages` for local verify/reset.  
5. Active organization: session + Better Auth organization active org; auto-select sole org claimed DONE (BL-004).  
6. Protected layouts/guards: workspace guards + DashboardShell permission nav.  
**Custom vs provider:** Session/password/org membership = Better Auth; marketplace permissions = Blinkera domain layer.

### 6.3 Authorization
See §7. Enforcement primarily in `database/src/access.ts` + action guards (`frontend/src/lib/server/*`, `workspace-guard`). Frontend hiding is secondary (BL-027/028).

### 6.4 User / org management
Organizations have `kind` (customer/provider/platform). Members have roles `owner|admin|member|support|finance`. Invitations table + UI on account. Company profiles: provider_profiles / buyer_profiles. Team management: invite/remove permissions; no full enterprise SSO.

### 6.5 Buyer journey (actual)
```mermaid
flowchart TD
  Join["/join buyer"] --> Reg["register/login"]
  Reg --> Org["organizations/new kind=customer"]
  Org --> Disc["/discover optional"]
  Disc --> BP["blueprint"]
  BP --> PN["/projects/new?fromDiscovery"]
  Org --> PN2["/projects/new manual"]
  PN --> Draft["project draft"]
  PN2 --> Draft
  Draft --> Analyze["AI analysis adapters"]
  Analyze --> Reqs["project_requirements"]
  Reqs --> Submit["submit to ops"]
  Submit --> Ops["ops review/publish"]
  Ops --> Rec["/recommendations after shortlist"]
  Rec --> Neg["negotiations / messages"]
  Neg --> Tx["commerce_transactions sandbox"]
```
Stages **missing/weak:** live payment settlement, rich multi-provider program board, deep clarification threads (BL-015 OPEN), portfolio of completed buyer work as reputation.

### 6.6 Provider journey (actual)
Onboarding wizard `/provider/onboarding` → profile `/provider` → list → category matches → `/opportunities` → proposal → ops evaluation → shortlist → negotiations/transactions. Portfolio/docs/work history/reviews tables exist; review UX depth partial. Type-specific factory/MOQ/equipment fields: type FK + progressive fields — not full per-vertical schemas.

### 6.7 Operations
`/admin` queues; prepare/publish opportunity; proposal evaluate/shortlist; verification; commerce; CFM inbox/audit. Workflows are functional in code+tests; not every button re-browsered this session.

### 6.8–6.13
Covered in dedicated sections 8–18.

**Limitations common to “implemented” features:** local/demo seed dependence; optional AI providers; Nest not owning writes; no production email provider; sandbox-only money movement.

---

## 7. Authentication and Authorization Audit

### Organization roles → permissions (CODE: `packages/domain/src/authorization.ts`)

| Permission | owner | admin | member | support | finance |
|---|---|---|---|---|---|
| organization:read | ✓ | ✓ | ✓ | ✓ | ✓ |
| organization:update | ✓ | ✓ | — | — | — |
| organization:delete | ✓ | — | — | — | — |
| member:invite/remove | ✓ | ✓ | — | — | — |
| request/project create/read/update | ✓ | ✓ | ✓ | — | — |
| provider:read | ✓ | ✓ | ✓ | — | — |
| provider:manage | ✓ | ✓ | — | — | — |
| opportunity:respond | ✓ | ✓ | ✓ | — | — |
| negotiation read/post | ✓ | ✓ | ✓ | — | — |
| agreement:read | ✓ | ✓ | ✓ | — | — |
| agreement:manage | ✓ | ✓ | — | — | — |
| support ticket create/read | ✓ | ✓ | ✓ | read | — |
| conversation read/post | ✓ | ✓ | ✓ | read | read |
| finance:self:read | ✓ | ✓ | ✓ | — | ✓ |

### Platform roles (platform org membership)

| Permission | owner/admin (Ops) | member (CEO) | support | finance |
|---|---|---|---|---|
| Full marketplace write set | ✓ | — | — | — |
| project:review / opportunity:read / commerce:read | ✓ | ✓ | review/read subset | commerce+ |
| support:ticket:* / conversation:moderate | ✓ | — | ✓ | moderate |
| commerce:manage / payout:approve | ✓ | — | — | ✓ |
| chat:unlock / dispute:decide / provider:verify | ✓ | — | — | — |

**Nav modes:** `resolvePlatformStaffNavMode` → `ops|ceo|finance|support`.

**Conflicts / notes:**
- Same role enum reused for tenant vs platform with different grant maps — powerful but easy to mis-seed.
- Org **kind** enforcement historically weak in authorize helper; BL-021 marked DONE — re-verify on every new action.
- SECURITY_AUDIT SEC findings partially remediated per backlog; treat residual staging exposure of `/dev/email` and non-prod credential UX as process risk.

---

## 8. Buyer Journey Audit

| Stage | Status | Evidence |
|---|---|---|
| Registration / join intent | IMPLEMENTED_NOT_FULLY_VERIFIED | `/join`, `/register` |
| Org creation | VERIFIED_COMPLETE | `/organizations/new` |
| Discovery conversational | PARTIALLY_IMPLEMENTED | `/discover*`, `ai/src/discovery.ts`, DB sessions |
| Blueprint | PARTIALLY_IMPLEMENTED | versions + OpenAI/deterministic |
| Project create/edit/draft | VERIFIED_COMPLETE | projects pages + DB |
| AI analysis | PARTIALLY_IMPLEMENTED | `analyzeProjectRequest` |
| Submit / ops status | VERIFIED_COMPLETE | domain transitions |
| Clarifications | PARTIALLY_IMPLEMENTED | `/clarifications` |
| Recommendations | PARTIALLY_IMPLEMENTED | shortlist feed |
| Negotiations / messages | PARTIALLY_IMPLEMENTED | |
| Transactions / payments | PARTIALLY_IMPLEMENTED / sandbox only | |
| Reviews of providers | PARTIALLY_IMPLEMENTED | gated reviews |
| Help/support | PARTIALLY_IMPLEMENTED | tickets |

---

## 9. Provider Journey Audit

| Stage | Status | Notes |
|---|---|---|
| Registration / provider org | VERIFIED_COMPLETE | |
| Onboarding wizard | VERIFIED_COMPLETE | save/resume |
| Profile / categories / capabilities | VERIFIED_COMPLETE | |
| Provider types | VERIFIED_COMPLETE | `provider_types` |
| Portfolio / documents / work history | PARTIALLY_IMPLEMENTED | |
| Verification submit/ops decide | PARTIALLY_IMPLEMENTED | `/admin/verification` |
| Opportunity discovery/matching | VERIFIED_COMPLETE | leaf category match + sync-on-list |
| AI recommendations | MOCKED_OR_HARDCODED / labeled | deterministic_dev hybrid |
| Proposal lifecycle | VERIFIED_COMPLETE | domain transitions + UI |
| Payouts / finance self | PARTIALLY_IMPLEMENTED | |
| Deep vertical attributes (MOQ, equipment, logistics lanes, etc.) | PARTIALLY_IMPLEMENTED / NOT_IMPLEMENTED | generic fields only |

---

## 10. Operations Journey Audit

| Workflow | Status |
|---|---|
| Project review queue | VERIFIED_COMPLETE |
| AI analysis display | PARTIALLY_IMPLEMENTED |
| Request clarification | PARTIALLY_IMPLEMENTED |
| Approve/reject requirements | VERIFIED_COMPLETE |
| Prepare/publish opportunity | VERIFIED_COMPLETE |
| Provider matching on publish | VERIFIED_COMPLETE |
| Proposal review/eval/shortlist | VERIFIED_COMPLETE |
| Verification docs | PARTIALLY_IMPLEMENTED |
| Support inbox / assignment | PARTIALLY_IMPLEMENTED |
| Chat unlock | PARTIALLY_IMPLEMENTED |
| Commercial audit | PARTIALLY_IMPLEMENTED |
| Category admin CRUD UI | NOT_IMPLEMENTED |
| User/role admin console | NOT_IMPLEMENTED |

---

## 11. Finance Journey Audit

| Capability | Status | Reality |
|---|---|---|
| Commission policies + progressive tiers/versions | VERIFIED_COMPLETE | domain + `/finance/policies/[id]` + tests |
| Overrides | PARTIALLY_IMPLEMENTED | tables + workflow |
| Ledger entries | VERIFIED_COMPLETE | real rows; honesty copy |
| Commerce transactions / milestones | PARTIALLY_IMPLEMENTED | |
| Sandbox payment intents/webhooks | PARTIALLY_IMPLEMENTED | gated by `BLINKERA_SANDBOX_AUTO_CONFIRM` |
| Paymob | NOT_IMPLEMENTED | stub `not_configured` |
| Refunds / payouts / reconciliation | PARTIALLY_IMPLEMENTED | schema+UI slices |
| Provider/buyer statements | PARTIALLY_IMPLEMENTED | account finance hub |
| Bank settlement / escrow claims | NOT_IMPLEMENTED | correctly not claimed |

---

## 12. Admin and CEO Journey Audit

### `/blinkera-ceo`
- **Data source:** `database/src/ceo-intelligence.ts` SQL aggregates (funnel, status mix, ledger commissions, GMV vs earned vs collected distinctions).  
- **AI insights:** `ai/src/ceo-insights.ts` — interpretive text on **live counts**; OpenAI optional; deterministic fallback; **must not invent GMV**.  
- Classification of typical widgets:

| Item | Class |
|---|---|
| Funnel / status counts | REAL_DATABASE_DATA / REAL_CALCULATED_METRIC |
| Ledger commission sums | REAL_CALCULATED_METRIC |
| GMV / collected labels | REAL_CALCULATED_METRIC when rows exist; honesty constraints |
| Generative “insight” prose | PARTIAL — model/deterministic interpretation of real counts |
| Forecasts / invented revenue | NOT_IMPLEMENTED (correctly absent) |

**Admin vs CEO:** Ops `owner/admin` writes `/admin`; CEO `member` read-only intelligence — CODE.

---

## 13. AI Architecture and Capability Audit

### Packages / modules
- TS: `ai/src/{config,project-analysis,discovery,blueprint,embeddings,multimodal,research,ops-review,buyer-assistant,proposal-draft,proposal-evaluation,ceo-insights,orchestrator,prompt-registry,pricing,usage,golden/*}`.  
- Python: `ai/python/app/{main.py,model.py,...}` FastAPI analyze.  
- Persistence: `ai_*` tables + `ai_usage_records` + `ai_runs`.  
- Worker: `packages/worker/src/ai-queue.ts`, `ai-run-handlers.ts`.

### Providers
| Provider | Behavior |
|---|---|
| `deterministic_dev` | Rule/heuristic labeled output; default fallback |
| `openai` | Chat Completions when `OPENAI_API_KEY` set |
| `gemini` | Official Google GenAI SDK (`@google/genai`) when `GEMINI_API_KEY` set; model via `GEMINI_MODEL` (default `gemini-3.8-flash`); shared via `ai/src/live-llm.ts` + `ai/src/providers/gemini.ts` |
| `python_nlp` | HTTP to `BLINKERA_NLP_URL` |

### Capability matrix

| Capability | Provider reality | Status |
|---|---|---|
| Business discovery turns | det + optional model | PARTIALLY_IMPLEMENTED |
| Blueprint generation | OpenAI path + det fallback | PARTIALLY_IMPLEMENTED |
| Project analysis | all three adapters | PARTIALLY_IMPLEMENTED |
| Requirement decomposition | packs via adapters / graft rules | PARTIALLY_IMPLEMENTED |
| Industry/category | NLP model + catalog | PARTIALLY_IMPLEMENTED |
| Provider matching | HARD eligibility + soft/embedding hybrid | PARTIALLY_IMPLEMENTED |
| Proposal evaluation | deterministic scoring + optional OpenAI | PARTIALLY_IMPLEMENTED |
| Proposal draft assistant | det/OpenAI for human edit | PARTIALLY_IMPLEMENTED |
| CEO insights | live counts + interpretive | PARTIALLY_IMPLEMENTED |
| Golden suite | deterministic only harness | VERIFIED_COMPLETE (**TEST** this session via package; also in root vitest suite) |
| Cost/usage tracking | `ai_usage_records` + pricing map | PARTIALLY_IMPLEMENTED |
| Prompt versioning | `prompt-registry.ts` | PARTIALLY_IMPLEMENTED |
| Human approval before publish/award | ops workflows | VERIFIED_COMPLETE (policy) |

**Critical honesty rule:** Function names like `analyzeProject` do **not** imply live LLM — inspect `BLINKERA_AI_PROVIDER` and stored `adapter` / `fallbackReason` fields.

### Gemini provider verification (2026-12-05)

| Item | Value |
|---|---|
| SDK | `@google/genai` (official) |
| Env | `BLINKERA_AI_PROVIDER=gemini`, `GEMINI_API_KEY` (server-only), `GEMINI_MODEL=gemini-3.8-flash` |
| Adapter paths | `ai/src/providers/gemini.ts`, `ai/src/live-llm.ts`, `ai/src/health.ts` |
| Commands | `pnpm ai:health`, `pnpm ai:smoke:gemini`, live vitest with `BLINKERA_RUN_GEMINI_LIVE=1` |
| Offline tests | `tests/ai-gemini-config.test.ts` (mocked/config) — passed |
| Health (real) | **PASS** — `ok=true`, model `gemini-3.8-flash`, latency ~176s under load |
| Smoke workflows (real) | project_analysis **PASS** (adapter=`gemini`, prompt `project-analysis.v2`, in/out tokens 430/375, ~37s); ops_review **PASS** (adapter=`gemini`, ~46s, tokens 567/445); discovery AR/mixed **FAIL→labeled deterministic** (transport/validation; `adapter=deterministic_dev`, `fallbackReason` set); blueprint contradiction **FAIL→labeled deterministic** (same honesty) |
| Later re-smoke | **BLOCKED** by Gemini HTTP 429 quota after successful earlier inference — not reported as Gemini success |
| Credential policy | Key never logged/printed; `sanitizeAiErrorMessage` redacts `AQ.` / `AIza` / `sk-` patterns |

---

## 14. Backend and API Inventory

### Nest modules (CODE)
`AppModule`, `HealthModule`, `AuthModule`, `ConfigModule`, `DatabaseModule`, `MeModule`, **`ProjectsModule`**.

| Method | Path | Authz | Status |
|---|---|---|---|
| GET | `/health` | public | readiness report |
| GET | `/v1/me` | session | current user |
| GET | `/v1/projects` | session + project:read | migrated list |

**Tests:** `backend` vitest **7/7 passed** this session (**TEST**).

### Primary business logic location
**Inappropriate-but-current:** Next server actions + `database/src/*.ts` repositories hold most marketplace writes. This is **ARCHITECTURALLY_INCORRECT** vs target topology, intentionally interim (ADR 0010).

---

## 15. Database Inventory

**Schema file:** `database/src/schema.ts` — **78** `pgTable` definitions.  
**Migrations:** `database/drizzle/0000_*.sql` … `0028_cfm_residual.sql`.

### Tables (symbol → SQL name) and purpose (summary)

| Table | Purpose / consumers |
|---|---|
| user, session, account, verification | Better Auth |
| organization, member, invitation | Tenancy |
| email_messages | Dev/outbox email |
| ai_usage_records, ai_runs, ai_discovery_*, ai_blueprint_versions, ai_embeddings, ai_memory_items, ai_user_feedback, ai_research_sources, ai_discovery_documents | AI platform |
| categories | Taxonomy (hierarchical parents + leaves) |
| projects, project_events, project_analyses, project_analysis_items, project_requirements | Buyer projects |
| opportunities, opportunity_matches, opportunity_events | Sourcing posts |
| proposals, proposal_versions, proposal_events, proposal_evaluations, proposal_shortlists | Offers |
| negotiation_threads/messages, agreements | Commercial dialogue / records |
| commission_policies, commission_policy_versions, commission_overrides, commission_calculations, financial_ledger_entries | Fees |
| provider_types, provider_profiles, profile categories/capabilities, portfolio, verification docs, work history, reviews | Provider ecosystem |
| draft_sessions, request_drafts* | Legacy/intake drafts |
| conversations, participants, messages, attachments, reads, message_reports | CFM messaging |
| ticket_categories, support_tickets, support_ticket_events, sla_targets | Support |
| commerce_transactions, milestones, events | Deals |
| payment_intents, payment_webhook_events, refunds, payment_methods | Payments |
| payouts, payout_events | Provider payouts |
| disputes | Dispute workflow |
| chat_unlock_policies | Controlled chat |
| commercial_audit_events | Audit |
| fee_term_acceptances, notification_preferences, reconciliation_records | CFM residual |
| buyer_profiles | Buyer org profile |
| notifications | In-app notices |

**Integrity notes:** Strong use of status enums in domain; tenant isolation via membership joins. Risks: BFF dual-path divergence; attachment binary storage incomplete; progressive commission complexity needs careful migration discipline.

**Seeds:** `db:seed`, `db:seed-platform-owner`, `db:seed-demo-marketplace`, `db:seed-synthetic-pe8` (gated by `BLINKERA_ALLOW_SYNTHETIC_SEED`).

---

## 16. Communications and Notifications Audit

| Feature | Status | Evidence |
|---|---|---|
| Unified conversations | PARTIALLY_IMPLEMENTED | CFM migrations 0026+; `/messages` |
| Participants + ACL | PARTIALLY_IMPLEMENTED | domain `canExternalParticipantSeeMessage` |
| Attachments metadata + download ACL | PARTIALLY_IMPLEMENTED | durable blob store weak |
| Read receipts / unread | PARTIALLY_IMPLEMENTED | `message_reads` |
| Internal notes / moderate | PARTIALLY_IMPLEMENTED | |
| Support tickets + ops inbox | PARTIALLY_IMPLEMENTED | `/support`, `/ops/inbox` |
| Controlled buyer–provider unlock | PARTIALLY_IMPLEMENTED | `chat_unlock_policies` |
| Negotiations bridge | PARTIALLY_IMPLEMENTED | |
| In-app notifications | PARTIALLY_IMPLEMENTED | table + pages + tests |
| Email notifications (prod) | NOT_IMPLEMENTED | outbox/unconfigured |
| Notification preferences | PARTIALLY_IMPLEMENTED | table + account prefs |
| SLA / escalation automation | PARTIALLY_IMPLEMENTED | tables; deep automation limited |
| Disputes | PARTIALLY_IMPLEMENTED | |

---

## 17. Transaction and Financial Audit

```mermaid
flowchart LR
  Agree["Agreement / selection"] --> Tx["commerce_transactions"]
  Tx --> MS["milestones"]
  Tx --> Calc["commission_calculations"]
  Calc --> Ledger["financial_ledger_entries"]
  Tx --> Pay["payment_intents sandbox"]
  Pay -->|gated confirm| WH["webhook sandbox"]
  Ledger --> Payout["payouts"]
  Paymob["paymob"] -.->|not_configured| Pay
```

- Commission math: domain progressive tiers — **real calculations** (tests: `cfm-progressive-*.test.ts`).  
- Payments: sandbox create stays PENDING unless `BLINKERA_SANDBOX_AUTO_CONFIRM` — **TEST** covered.  
- Paymob: stub only.  
- Do **not** infer production payments from UI pages.

---

## 18. Profiles, Portfolio, Work History and Reviews Audit

| Area | Status |
|---|---|
| Provider profile listing draft/listed | VERIFIED_COMPLETE |
| Public `/providers/[slug]` | PARTIALLY_IMPLEMENTED |
| Portfolio items | PARTIALLY_IMPLEMENTED |
| Verification documents workflow | PARTIALLY_IMPLEMENTED |
| Work history | PARTIALLY_IMPLEMENTED |
| Reviews (gated) | PARTIALLY_IMPLEMENTED |
| Buyer profiles | PARTIALLY_IMPLEMENTED |
| Response/delivery performance metrics | NOT_IMPLEMENTED / shallow |
| Certifications as first-class verified claims | PARTIALLY_IMPLEMENTED (docs) |

---

## 19. Infrastructure, Jobs and Integrations Audit

| Component | Actual |
|---|---|
| Redis + BullMQ worker | Implemented (`packages/worker`); CI `worker:smoke` |
| Queues | Catalog/category sync + AI run handlers |
| File storage | No S3/GCS product store found; attachment records partial |
| Email | Outbox / unconfigured — no SendGrid/SES production wire |
| Logging/monitoring | Basic; no full APM inventory verified |
| Docker compose | postgres, redis, nlp |
| Vercel | Web only |
| CI | migrate+seed+check+worker smoke+audit |

**What runs locally depends on operator** — Redis/NLP/API not assumed up during this audit.

---

## 20. Testing and Quality Audit

### Executed this session (**TEST**)
| Suite | Result |
|---|---|
| Root `pnpm exec vitest run` | **36 files, 116 tests passed** (~26s) |
| `pnpm --filter @blinkera/api test` | **3 files, 7 tests passed** |

### Inventory
- Root `tests/*.ts`: 36 focused integration/unit files (auth, IDOR, CFM, AI golden, ops lists, blueprint, commerce, etc.).  
- Broader recursive `*.test.ts` count reported high due to nested packages/node tooling — treat **36 root + 3 API** as primary product suite.  
- **Missing:** Playwright E2E (BL-012 OPEN), axe (BL-017), Lighthouse (BL-020), systematic load tests, visual regression.

### Coverage gaps
Live OpenAI, live Paymob, production email, full browser matrix, Nest write domains, every CFM UI click-path.

---

## 21. UI/UX and Visual Design Audit

**Sources:** `UI_UX_AUDIT.md`, `DESIGN_SYSTEM.md`, code shells (`DashboardShell`, marketing layouts). **BROWSER exhaustive re-pass: NOT VERIFIED this session.**

| Issue | Route(s) | Problem | Why it matters | Recommended fix | Priority |
|---|---|---|---|---|---|
| Dense ops/buyer forms | `/admin*`, `/projects*`, `/finance*` | Sparse/console density vs brokerage product | Users perceive MVP not platform | Hierarchy, progressive disclosure, stronger empty/next actions | P1 |
| Design system adoption incomplete | many | Tokens exist; pages uneven | Inconsistent trust | Enforce DESIGN_SYSTEM.md on new work | P1 |
| SEO/visual social | sitewide | No OG/sitemap | Growth/share | BL-016 | P3 |
| Hydration risk | historically SiteHeader/admin/projects | Overlays block UX | Trust/a11y | Confirm BL-001 remains green in browser | P1 verify |
| Mobile nav | DashboardShell | Must remain usable | Ops on tablet | Keep sidebar≥768; Menu below | P2 |
| Legal draft | `/terms` `/privacy` | Counsel-grade missing | Compliance | Counsel replace | P3 |
| Help Center | — | Only FAQ | Support load | Dedicated help IA | P3 |
| RTL parity | `/ar/*` | Some copy lag risk | AR market | Continuous key parity | P2 |

Visual screenshots: historical under `screenshots/`; not refreshed for every route here.

---

## 22. Security Audit

Summarized from `SECURITY_AUDIT.md` + backlog remediations + CODE:

| Topic | State |
|---|---|
| Server-side authorize on repos | Present (good baseline) |
| IDOR tests | Present (`idor.integration.test.ts`, `cfm-idor-access.test.ts`) — not proof of 100% coverage |
| Sandbox payment gating | BL-026 DONE + tests |
| `/dev/email` session gate | BL-018 DONE claimed |
| Org kind in authorize | BL-021 DONE claimed |
| Nest public exposure | Keep private until full migration |
| CSRF | Cookie/SameSite model; deploy config review needed |
| Secrets | `.env*` present locally — **values not audited/printed**; never commit |
| Rate limiting | Not comprehensively verified as product-wide |
| Webhook auth | Sandbox signature; Paymob N/A |
| Audit logging | commercial_audit_events partial |

No destructive penetration testing performed.

---

## 23. Performance and Scalability Audit

| Risk | Evidence | Impact |
|---|---|---|
| Large ops lists | Historically unpaged; CIP-4 added filters/pagination | Mitigated for opportunities/proposals lists |
| N+1 / missing indexes | Not fully profiled | Unknown hotspots |
| AI latency | Live OpenAI/NLP unbounded UX | Timeouts/fallbacks needed in prod |
| Next BFF monolith load | All traffic on web node | Scale ceiling |
| Redis worker single | Basic queues | OK for early stage |
| Bundle size / Lighthouse | BL-020 OPEN | Unknown scores |
| Image optimization | Marketing hero exists; attachment CDN absent | |

---

## 24. Complete Missing Features Inventory

### C1 Product/business gaps
- Live payment capture & licensed escrow  
- Platform admin (users, roles UI, category CRUD)  
- Full multi-provider program orchestration UX  
- Industry/category marketing + SEO growth pack  
- Production email + notification delivery  
- Deep vertical provider schemas  
- Autonomous research-grade AI (still advisory + often deterministic)

### C2 User journey gaps (examples)

| Role | Missing stage | Current | Needed |
|---|---|---|---|
| Buyer | Paid settlement | Sandbox pending | Paymob + statements |
| Buyer | Clarification depth | Single Q/A | Threads BL-015 |
| Provider | Vertical capacity/MOQ UX | Generic | Type schemas |
| Ops | Category admin | Seed/sync | CRUD UI BL-014 |
| Finance | Live reconciliation bank | Records only | Provider integration |
| CEO | Forecasting | Absent (correct) | Only if real model defined |
| Admin | User management | Seed/SQL | Console |

For each: FE pages + Nest/domain services + migrations + permissions + notifications + acceptance = “role completes goal without SQL.”

### C3 AI gaps
Real always-on model in prod; conversational memory quality; research multimodality beyond stubs; semantic matching quality eval beyond golden det; cost budgets; human-in-loop UI polish; no fake “AI complete” labeling.

### C4 Provider ecosystem gaps
Factories, logistics, agencies, legal, etc. need structured attributes/workflows beyond `provider_types` + generic capabilities — still largely **generic profile**.

### C5–C7
See §§16–18: attachment store, SLA automation, live email, reputation metrics, certification verification depth.

### C8 Design
See §21.

### C9 Architecture
Nest write migration; remove remaining BFF domains; keep AI out of DB; contracts alignment; dead draft_session paths review.

### C10 Security
Complete IDOR matrix; rate limits; staging credential policy; webhook hardening for future Paymob.

### C11 Performance
Lighthouse baseline; index audit; AI timeouts; CDN for media.

---

## 25. Bugs and Broken Functionality

| Item | Status | Notes |
|---|---|---|
| Stale ROUTE_INVENTORY / FEATURE_MATRIX claims (Nest thin-only, payments MISSING, `/providers` broken) | DOC BUG | Contradict current code — planning hazard |
| Paymob | NOT_IMPLEMENTED | Not a bug; honesty |
| Live email | NOT_IMPLEMENTED | |
| Playwright absence | PROCESS GAP | Regressions slip |
| Possible residual hydration | VERIFY | BL-001 DONE claimed; re-browser |
| Dual architecture paths | ARCH | Feature parity risk |

No runtime exception hunt across all routes this session.

---

## 26. Technical Debt and Architectural Problems

1. Next BFF owns most marketplace writes (ADR 0010 residual).  
2. Doc inventories outdated vs 69 routes / CFM / Nest projects.  
3. AI adapter grafting historically risked dishonest labels (fixes claimed; keep tests).  
4. Role enum overload (tenant vs platform).  
5. Attachment storage incomplete.  
6. `draft_sessions` / request_drafts may be legacy parallel to projects.  
7. Vercel deploys web only — API/worker/nlp ops undefined for prod.  
8. Synthetic seed power requires strict env discipline.

---

## 27. Previous Requirements Not Implemented

From RTM / backlog OPEN / vision:

| ID | Requirement | State |
|---|---|---|
| RT-18 / BL-014 | Platform admin console | NOT_IMPLEMENTED |
| RT-19 | Nest owns marketplace | PARTIALLY_IMPLEMENTED |
| RT-20 / BL-013 | Live payments | NOT_IMPLEMENTED (sandbox only) |
| RT-23 / BL-012/016/017 | Playwright, SEO, axe | NOT_IMPLEMENTED |
| BL-015 | Clarification thread depth | OPEN |
| BL-020 | Lighthouse | OPEN |
| Vision | Full vertical provider schemas | PARTIAL |
| Vision | Production email provider | NOT_IMPLEMENTED |
| Vision | Escrow/licensed payments | NOT_IMPLEMENTED |

---

## 28. Recommended Development Backlog

### P0 Critical

| ID | Description | Why | Current | FE | BE | DB | AI | Design | Deps | Acceptance | Complexity |
|---|---|---|---|---|---|---|---|---|---|---|---|
| P0-1 | Keep payment honesty + gate sandbox in all envs | Prevent false paid | Sandbox gated | Confirm UI copy | Webhook guards | — | — | — | BL-026 | Cannot mark paid in prod without provider | S |
| P0-2 | Do not expose Nest publicly until write migration plan | Authz dual-path | Partial Nest | — | Continue domain migrate | — | — | — | ADR 0010 | Health auth ready; no orphan public API | L |
| P0-3 | Refresh planning docs to match code | Stop false gaps | Stale inventories | — | — | — | — | — | This audit | ROUTE/FEATURE/RTM aligned | S |

### P1 High

| ID | Description | Complexity |
|---|---|---|
| P1-1 | Migrate next Nest read/write domain off BFF (proposals or opportunities) | L |
| P1-2 | Paymob adapter behind credentials + verified webhooks (or explicit defer) | XL |
| P1-3 | Browser verify hydration/shell claims still green | S |
| P1-4 | Platform category + user admin (BL-014) | L |
| P1-5 | Production email provider path | M |
| P1-6 | Attachment blob store + ACL | L |
| P1-7 | Playwright smoke critical journeys | M |

### P2 Medium

| ID | Description | Complexity |
|---|---|---|
| P2-1 | Clarification threads BL-015 | M |
| P2-2 | Provider vertical attribute packs | L |
| P2-3 | SEO pack BL-016 | S |
| P2-4 | Reputation/performance metrics | M |
| P2-5 | UX density pass on finance/commerce forms | M |
| P2-6 | AI quality eval beyond golden det (keyed staging) | M |

### P3 Low

| ID | Description | Complexity |
|---|---|---|
| P3-1 | axe a11y BL-017 | M |
| P3-2 | Lighthouse BL-020 | S |
| P3-3 | Help Center | M |
| P3-4 | Counsel-grade legal | S (content) |
| P3-5 | Deeper CEO analytics (only with real definitions) | L |

Each task inherits: permissions from §7, notifications where state changes, acceptance = tested path + honesty labels.

---

## 29. Overall Project Readiness Assessment

Qualitative ratings (evidence-based; **no invented completion %**):

| Area | Assessment |
|---|---|
| Product completeness | Mid-stage brokerage prototype; core loop present; commercial live incomplete |
| Frontend | Broad route coverage; UX density uneven; i18n present |
| Backend | Domain+DB strong; Nest thin/partial |
| AI | Real adapter architecture; often deterministic; golden suite solid |
| Database | Rich CFM/marketplace schema; migrations through 0028 |
| Authentication | Better Auth solid for local |
| Authorization | Domain RBAC + server authorize — good; residual process risks |
| Design | Marketing stronger than workspace; system tokens exist |
| Testing | Strong unit/integration vitest; weak E2E browser automation |
| Security | Baseline good; staging discipline required |
| Performance | Untested at scale |
| Operations | Desk usable with filters; admin console missing |
| Financial readiness | Ledger/commission strong; **not** payment-production-ready |
| Production readiness | **Not ready** for paid production without payments, email, Nest/API ops, SEO/security hardening |

---

## 30. Unverified Areas and Audit Limitations

1. **No exhaustive browser pass** of all 69 routes this session (prior UI/route audits used as secondary).  
2. **Live OpenAI** and **live NLP container** behavior not re-probed this session.  
3. **Production/staging deploy** not exercised; Vercel web-only.  
4. **Full index/query plan** performance profiling not run.  
5. **Every server action** not individually re-audited for BL-021/027 regressions — sampled via tests + docs.  
6. **Git working tree** already had many modified files before audit; this audit added only this report file.  
7. **Secret values** intentionally not inspected.  
8. Stale docs (`ROUTE_INVENTORY` page count, FEATURE_MATRIX Nest/payments rows) may confuse — prefer code + this report.

---

## 31. Recommended Next Steps (exact next 10)

1. **P0-3** Align `ROUTE_INVENTORY.md` / `FEATURE_MATRIX.md` / RTM with this audit (docs-only).  
2. **P1-3** Browser-verify hydration + DashboardShell on `/admin`, `/projects`, `/finance`, `/blinkera-ceo`.  
3. **P1-1** Migrate one more Nest domain (e.g. opportunities read) with parity tests.  
4. **P0-1** Confirm sandbox flags + honesty copy on transaction pages in a staging checklist.  
5. **P1-7** Add Playwright smokes: login → projects → admin publish → provider proposal.  
6. **P1-5** Choose and wire production email provider behind `EMAIL_DELIVERY`.  
7. **P1-4** Scope BL-014 category admin MVP.  
8. **P1-6** Decide object storage for message/verification attachments.  
9. **P2-2** Define first vertical schema (e.g. manufacturing MOQ/capacity) beyond generic profile.  
10. **P1-2** Explicit go/no-go on Paymob; until go, keep `not_configured` and never claim paid.

---

## Appendix A — Test execution log (this session)

```
Root vitest:  Test Files  36 passed (36) | Tests  116 passed (116)
API vitest:   Test Files  3 passed (3)  | Tests  7 passed (7)
Exit code: 0
```

## Appendix B — Status vocabulary (enforced)

`VERIFIED_COMPLETE` | `IMPLEMENTED_NOT_FULLY_VERIFIED` | `PARTIALLY_IMPLEMENTED` | `UI_ONLY` | `MOCKED_OR_HARDCODED` | `BROKEN` | `NOT_IMPLEMENTED` | `ARCHITECTURALLY_INCORRECT` | `DEPRECATED_OR_DUPLICATED`

## Appendix C — Source modification statement

This audit **did not** modify application source, dependencies, env values, auth config, databases, or migrations. It created **only** `BLINKERA_CURRENT_STATE_AUDIT.md`.

---

## SOURCE: `SYSTEM_DESIGN.md`

<a id="source-system-design-md"></a>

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
  - `gemini` — when `GEMINI_API_KEY` is set; model via `GEMINI_MODEL` (default `gemini-3.8-flash`); official `@google/genai` SDK
  - Health: `pnpm ai:health` · Gemini smoke: `pnpm ai:smoke:gemini` · live vitest gate: `BLINKERA_RUN_GEMINI_LIVE=1`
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

---

## SOURCE: `docs/architecture/DECISIONS.md`

<a id="source-docs-architecture-decisions-md"></a>

# Architecture decisions index

| ID | Title | Status |
|---|---|---|
| [0002](./adr/0002-authentication-and-tenancy.md) | Better Auth + org tenancy + email outbox modes | Accepted |
| [0003](./adr/0003-projects-and-provider-profiles.md) | Private projects + listed provider profiles | Accepted |
| [0004](./adr/0004-application-topology.md) | Next.js web + NestJS API + worker target topology | Accepted |
| [0005](./adr/0005-persistence-orm.md) | Retain Drizzle (defer Prisma) | Accepted |
| [0006](./adr/0006-design-system.md) | Tailwind/shadcn incremental adoption | Accepted |
| [0007](./adr/0007-identity-and-rbac-expansion.md) | Better Auth retained; expand RBAC + org kinds | Accepted |
| [0008](./adr/0008-project-opportunity-separation.md) | Project ≠ opportunity ≠ proposal | Accepted |
| [0009](./adr/0009-multi-requirement-opportunities.md) | Many requirements/opportunities per business project | Accepted |
| [0010](./adr/0010-nest-api-readiness.md) | Nest stays private until domain migration; honest `/health` | Accepted |
| [0011](./adr/0011-provider-ecosystem-2.md) | Provider Ecosystem 2.0 foundations (types, verification, taxonomy parents) | Accepted |
| [0012](./adr/0012-ai-intelligence-engine-2.md) | AI Intelligence Engine 2.0 (orchestrator, discovery→blueprint first slice) | Accepted |

## Conflict resolutions (summary)

1. **NestJS vs modular monolith:** Target NestJS API; migrate domains incrementally; preserve working Next handlers until replaced.  
2. **Prisma vs Drizzle:** Keep Drizzle to protect migrations, Better Auth adapter, and PGlite tests.  
3. **Tailwind now vs later:** Introduce with new UI package; migrate screens gradually.  
4. **Rich roles vs owner/admin/member:** Expand via org kind + role families; don’t break existing memberships.  
5. **Directive project statuses vs current four:** Add marketplace aggregates rather than overloading workspace project status.

---

## SOURCE: `docs/product/BLINKERA_PRODUCT_VISION.md`

<a id="source-docs-product-blinkera-product-vision-md"></a>

# Blinkera product vision

**Updated:** 2026-12-01  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](../../BLINKERA_MASTER_EXECUTION.md)

## Promise

Tell Blinkera what you want to achieve. The platform understands what you need, identifies the right providers across categories, helps compare real proposals, and guides execution — without requiring the customer to know business terminology or procurement.

Blinkera is **not** only a product marketplace, supplier directory, freelance board, or chatbot.

## Core domain split

| Aggregate | Meaning |
|---|---|
| **Business Project** | One customer goal / idea / problem |
| **AI Analysis** | Structured understanding with facts vs inferences |
| **Requirement** | One identified need inside the project (software, marketing, legal, manufacturing, …) |
| **Opportunity** | Publishable sourcing post for **one** approved requirement (or linked set) |
| **Proposal** | Provider offer against one opportunity |
| **Evaluation / Recommendation** | Per-opportunity scoring and shortlist |
| **Transaction / Commission** | Commercial record after selection |

A project may produce **many** requirements and **many** opportunities. Providers only see the opportunity matching their categories.

## Journey (target)

1. Customer explains outcome in plain language  
2. AI extracts needs + categories + gaps (human-reviewed)  
3. Operations edits/approves requirements and publishes opportunities  
4. Matched providers propose per opportunity  
5. AI evaluates proposals **per category/opportunity**  
6. Operations shortlists; customer decides  
7. Blinkera records agreements and commissions honestly (no fake escrow)

## Implementation note

Existing code still completes a thinner path (often one primary category). Migration to multi-requirement publishing is incremental and tracked in the master execution file.

---

## SOURCE: `docs/product/BEGINNER_BUSINESS_JOURNEY.md`

<a id="source-docs-product-beginner-business-journey-md"></a>

# Blinkera — Complete Beginner-to-Business Owner Journey

**Status:** Product source of truth for the buyer discovery + execution path  
**Promise:** From Business Idea to Business Reality  
**Related:** [BLINKERA_MASTER_EXECUTION.md](../../BLINKERA_MASTER_EXECUTION.md), [SYSTEM_DESIGN.md](../../SYSTEM_DESIGN.md)

This document defines the intended end-to-end journey. Implementation ships in vertical slices. Do not present unfinished stages as live AI, verified market data, or guaranteed profits.

---

## Two connected stages

1. **Business Discovery** — Help someone who may know nothing understand what business to start and whether it makes sense.
2. **Business Execution & Sourcing** — Turn the plan into Blinkera projects/opportunities, find Providers, compare real proposals, and manage commercial work.

Do not overwhelm beginners: one meaningful question at a time, allow “I don’t know”, explain terms, auto-save progress, show progress without making it feel like an exam.

---

## Persona

Someone who wants to start a business and may have capital, a vague idea, a brand ambition, a factory/import/trade intent, industry experience without commercial clarity, or almost no prior knowledge.

They typically do not know what to start, whether it is profitable, capital needs, products, customers, sourcing, manufacturing, suppliers, licenses, costs, or how to launch.

Blinkera must guide them without assuming prior business knowledge.

---

## Journey phases (target)

| Phase | Intent |
|---|---|
| 1 | First visit & discovery — homepage dual paths |
| 2 | Understand the person — capital, location, interests, experience, time, risk, goal |
| 3 | Discover & compare business opportunities |
| 4 | Validate idea / market (no invented statistics) |
| 5 | Business model, products, financial model, budget |
| 6 | Execution roadmap & resource checklist |
| 7 | Create Blinkera project + sourcing requirements + user approval |
| 8 | Provider discovery, opportunities, proposals, AI-assisted compare |
| 9 | Negotiate, agree, execute, complete |
| 10 | Post-launch growth / reorders / new projects |

### Homepage paths (required)

1. **I have a business idea.**
2. **I want to start a business, but I don’t know what to do.**

### Glance checklist

1 Discover Blinkera → 2 Choose start path → 3 Situation → 4 Budget → 5 Interests/experience → 6 Opportunities → 7 Compare → 8 Choose direction → 9 Validate → 10 Research → 11 Customers → 12 Model → 13 Products → 14 Finance → 15 Budget → 16 Roadmap → 17 Resources → 18 Project → 19 Sourcing needs → 20 Approve → 21 Providers → 22 Publish → 23 Proposals → 24 Evaluate → 25 Compare → 26 Negotiate → 27 Agree → 28 Execute → 29 Complete → 30 Grow.

---

## Honesty rules

- Estimates are preliminary, not guaranteed returns.
- Unavailable data must be stated as unavailable.
- AI must not invent supplier ratings, certifications, prices, or capabilities.
- No opportunity publishes without required user consent and Blinkera review.
- Binding agreements require proper legal integration when claimed.
- Deterministic/demo guide behavior must be labeled until live model workflows are wired and validated.

---

## SOURCE: `PRODUCT_REQUIREMENTS.md`

<a id="source-product-requirements-md"></a>

# Blinkera Product Requirements

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md)  
**Vision:** [docs/product/BLINKERA_PRODUCT_VISION.md](docs/product/BLINKERA_PRODUCT_VISION.md)

## Product

Blinkera is an AI-powered B2B discovery, sourcing, and managed brokerage platform. It helps buyers discover what they need, then connect to matched providers through Operations-mediated opportunities, proposals, and commercial records.

**Promise:** From business idea → qualified providers, comparable proposals, and real commercial opportunities — with honest AI labeling.

## Roles

| Role | Org kind | Primary workspace |
|---|---|---|
| Buyer | `customer` | `/projects`, `/discover`, `/recommendations` |
| Provider | `provider` | `/provider`, `/opportunities`, `/proposals` |
| Operations | `platform` (ops admin) | `/admin`, `/ops/inbox` |
| Finance | `platform` (finance permission) | `/finance` |
| Support | `platform` (support permission) | `/support`, `/ops/inbox` |
| CEO | `platform` (CEO seat) | `/blinkera-ceo` |

## Core journeys (acceptance summary)

1. **Buyer:** register → org → discover/project → AI blueprint/analysis → submit → ops publish → receive shortlists → agree → transaction records → review when eligible.
2. **Provider:** register → company profile → list → matched opportunities → proposal → selection → transaction → payout records (sandbox until Paymob).
3. **Operations:** review project → publish opportunities → evaluate/shortlist → manage unlock/tickets/disputes.
4. **Finance:** policies/versions → calculations → ledger → payouts/reconciliation (no fake paid states).

## Non-negotiables

- No fake AI, payments, verification, reviews, or metrics.
- Server-side authz and tenant isolation.
- Decimal-safe money; immutable policy versions on commercial rows.
- Frontend must not own commercial rules long-term (Nest migration incremental).

## Module checklist

| Module | Requirement | Status (2026-12-02) |
|---|---|---|
| Public website | Home + how-it-works + audience pages + legal | Partial — home/start; dedicated public pages in CIP-2 |
| Auth | Join/login/register/reset; buyer vs provider intent | Working (compact UI) |
| Buyer workspace | Projects, discovery, clarifications, recommendations | Partially working |
| Provider workspace | Profile, onboarding, opportunities, proposals | Working / partial depth |
| Ops | Desk, publish, shortlist, inbox, audit | Working; desk density OPEN (BL-010) |
| Finance | Policies, progressive tiers, ledger, payouts | Working (sandbox payments) |
| AI | Discovery, blueprint, matching, evaluation | Working with honesty labels; golden eval VERIFIED (AI-10) |
| CEO | Live counts + ledger; no invented GMV | Working |
| Platform admin users/categories UI | Full admin console | Missing (BL-014) |
| Live payments | Paymob or equivalent | Missing / not configured |

## Acceptance for “done”

A feature is done only when the journey works, authz is enforced, UI is responsive EN/AR, errors/empty/loading exist, tests or visual verification pass, and docs are updated honestly.

---

## SOURCE: `REQUIREMENTS_TRACEABILITY.md`

<a id="source-requirements-traceability-md"></a>

# Requirements Traceability Matrix

**Updated:** 2026-12-02  
**Sources:** CIP vision prompt · [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) · [ROUTE_INVENTORY.md](ROUTE_INVENTORY.md) · [FEATURE_MATRIX.md](FEATURE_MATRIX.md) · [BLINKERA_IMPROVEMENT_BACKLOG.md](BLINKERA_IMPROVEMENT_BACKLOG.md)

Status: `IMPLEMENTED_AND_VERIFIED` | `PARTIALLY_IMPLEMENTED` | `UI_ONLY` | `MOCKED` | `NOT_IMPLEMENTED` | `NEEDS_REDESIGN` | `OBSOLETE`

| ID | Requirement | Module / routes | Evidence | Status | Gap / action | Priority |
|---|---|---|---|---|---|---|
| RT-01 | Public homepage explains product | `/` + public pages | `page.tsx` + MarketingShell | PARTIALLY_IMPLEMENTED | Home still primary; dedicated pages shipped CIP-2 | P2 |
| RT-02 | How Blinkera works | `/how-it-works` (+ home anchor) | New page | IMPLEMENTED_AND_VERIFIED | Keep home section as secondary | — |
| RT-03 | For buyers / for providers | `/for-buyers` `/for-providers` | New pages | IMPLEMENTED_AND_VERIFIED | — | — |
| RT-04 | About / Contact / FAQ / Help | `/about` `/contact` `/faq` | New pages | IMPLEMENTED_AND_VERIFIED | Contact is honest (no fake mailer) | — |
| RT-05 | Terms / Privacy | `/terms` `/privacy` | New pages | PARTIALLY_IMPLEMENTED | Draft labeled; counsel replace later | P3 |
| RT-06 | Auth join/login/register/reset | `/join` `/login` `/register` … | Better Auth + pages | PARTIALLY_IMPLEMENTED | Compact UI; keep quiet polish | P1 |
| RT-07 | Buyer vs provider registration | `/join` intent | Working | IMPLEMENTED_AND_VERIFIED | — | — |
| RT-08 | Orgs + memberships | `/account` `/organizations/new` | DB + invite UI | IMPLEMENTED_AND_VERIFIED | Invite form on account for owners/admins (BL-025) | — |
| RT-09 | Buyer projects + analysis | `/projects*` | DB + AI adapters | PARTIALLY_IMPLEMENTED | Honesty + NLP quality | P1 |
| RT-10 | Discovery + blueprint | `/discover*` | AI + DB + DashboardShell | IMPLEMENTED_AND_VERIFIED | CIP-3: gated project CTA until blueprint exists | — |
| RT-11 | Blueprint → project prefill | `/projects/new?fromDiscovery=` | `loadBlueprintProjectDefaults` + `createProjectFromBlueprintSession` | IMPLEMENTED_AND_VERIFIED | CIP-3: handoff cookie/middleware + org `next` + integration test + live EN/AR/mobile | — |
| RT-12 | Ops publish + shortlist | `/admin*` | Working desk + CIP-4 paging/filters | IMPLEMENTED_AND_VERIFIED | Deeper IA polish optional | — |
| RT-13 | Provider profile + matching | `/provider*` `/opportunities` | Working | PARTIALLY_IMPLEMENTED | Deeper analytics later | P2 |
| RT-14 | Proposals + evaluation | `/proposals*` `/admin/proposals*` | Deterministic + optional OpenAI | PARTIALLY_IMPLEMENTED | Keep labels | P2 |
| RT-15 | Comms tickets + unlock chat | `/messages` `/support` `/ops/inbox` | CFM migrations | PARTIALLY_IMPLEMENTED | Attachment storage later | P2 |
| RT-16 | Progressive commission + finance | `/finance*` | Domain + UI | PARTIALLY_IMPLEMENTED | Live Paymob missing | P2 |
| RT-17 | CEO intelligence | `/blinkera-ceo` | Live SQL counts | PARTIALLY_IMPLEMENTED | No forecasts | P2 |
| RT-18 | Platform admin users/categories | — | Missing | NOT_IMPLEMENTED | BL-014 | P2 |
| RT-19 | Nest owns marketplace API | `GET /v1/projects` + health/me | CIP-5 / BL-030 | PARTIALLY_IMPLEMENTED | Projects list migrated; other Nest domains still on BFF | P1 |
| RT-19a | AI golden evaluation suite | `@blinkera/ai/golden` + `eval:golden` | AI-10 | IMPLEMENTED_AND_VERIFIED | CLI 8/8 + vitest; labeled deterministic only | — |
| RT-20 | Live payments | Payment port sandbox | `payments.ts` + webhook + transaction UI | PARTIALLY_IMPLEMENTED | Sandbox create=PENDING; confirm gated (BL-026 **DONE**). Live Paymob still absent (BL-013) | P2 |
| RT-20a | No silent sandbox payment success | `sandboxPaymentConfirmEnabled` | Env helper + webhook 403 + unit tests | IMPLEMENTED_AND_VERIFIED | BL-026 | — |
| RT-24 | Server-side authz defense-in-depth | `cfm-actions` + `workspace-guard` | BL-027 | IMPLEMENTED_AND_VERIFIED | Finance/ops/support guards on CFM mutations; org-scoped actions keep session+org | — |
| RT-25 | Role-aware staff navigation | `DashboardShell` + `resolvePlatformStaffNavMode` | BL-028 | IMPLEMENTED_AND_VERIFIED | Finance/support/CEO nav trees omit ops-only links; unlock UI ops-only | — |
| RT-26 | Finance/support provisioning | seed + invites + BA roles | BL-029 | IMPLEMENTED_AND_VERIFIED | Seed finance/support seats; platform invite roles; role-aware enter CTAs | — |
| RT-27 | No database→AI inversion | `database` deps | BL-030 residual | IMPLEMENTED_AND_VERIFIED | `@blinkera/ai` removed from database package; web/worker orchestrate | — |
| RT-21 | Design system quiet premium | `globals.css` | Tokens exist | PARTIALLY_IMPLEMENTED | Document + tighten CIP-2 | P2 |
| RT-22 | EN/AR RTL | layout + messages | Working | PARTIALLY_IMPLEMENTED | Keep parity on new pages | P2 |
| RT-23 | Playwright smoke / a11y / SEO | — | Missing | NOT_IMPLEMENTED | BL-012/016/017 | P3 |

## OPEN backlog fold-in

BL-012–017, BL-020 remain OPEN per improvement backlog — tracked here, not duplicated as a competing roadmap. BL-010/BL-025 done via CIP.

---

## SOURCE: `FEATURE_MATRIX.md`

<a id="source-feature-matrix-md"></a>

# Blinkera Feature Matrix

**Audit date:** 2026-12-02  
Statuses: `WORKING` | `PARTIALLY_WORKING` | `BROKEN` | `MISSING` | `NOT_TESTABLE` | `NOT_APPLICABLE`

Evidence types: **Browser**, **API**, **DB**, **Code**, **Unit test**

| ID | Feature | Status | Intended | Actual | Missing / broken | Evidence | Recommended fix | Acceptance criteria |
|---|---|---|---|---|---|---|---|---|
| F01 | Email/password registration | PARTIALLY_WORKING | Create verified accounts | Login works for seeded users; fresh signup not re-executed | Full new-user E2E this pass | Code `register/page.tsx`; Auth | Re-run clean signup + email verify path | New user can register, verify (or honest skip), open hub |
| F02 | Login | WORKING | Session cookie auth | Ops/buyer/provider login succeeded | Hydration overlays in dev | Browser | Fix hydration | Login without console errors |
| F03 | Org create / active org | PARTIALLY_WORKING | Select workspace | Works; provider deep-link without active org redirects to create | Auto-select single membership | Browser `/account`, `/organizations/new` | Auto-activate sole org on login | Single-org users skip hub friction |
| F04 | Buyer project create | PARTIALLY_WORKING | Long-form brief → project | Pages + actions exist; create not re-run | Fresh create this pass | Code + existing demos | Smoke create project | Project row appears with draft status |
| F05 | AI project analysis | PARTIALLY_WORKING | Structured multi-need analysis | Deterministic on demo projects; NLP service live; OpenAI when keyed | Marketing still says “deterministic only”; NLP confidence low | Browser project detail; NLP API | Sync honesty copy; improve NLP packs | Adapter label matches runtime; valid schema |
| F06 | Multi-requirement packs | WORKING | Many needs per project | Buyer sees software/UI/marketing/legal pack | Irrelevant extras in NLP packs | Browser project #51 | Rank/filter requirements | Pack shows only justified needs |
| F07 | Clarifications | PARTIALLY_WORKING | Ops ask / buyer answer | CRUD path in DB + pages | Not deep browser tested | Code clarifications + migration 0017 | E2E smoke | Round-trip answer updates requirement |
| F08 | Ops prepare/publish opportunity | WORKING | One opportunity per requirement | Desk shows published posts; packs exist | Desk list dense/unpaged | Browser `/admin` | Pagination/filters | Publish creates matches for listed providers |
| F09 | Provider profile + list | WORKING | Draft → listed | Softa listed; provider1 listed | Softa empty inbox historical (fixed via sync) | DB + browser | Keep sync-on-list | Listing backfills published matches |
| F10 | Provider matching | WORKING | Category eligibility matches | Softa 24; provider1 21 | Match quality depends on NLP categories | DB + browser | Tighten eligibility + AI categories | Only relevant categories match |
| F11 | Proposal draft/submit | PARTIALLY_WORKING | Versioned commercial proposals | Forms + DB + seed proposals | Fresh draft submit not browser-clicked | Code + seed + ops inbox | Browser submit smoke | Draft → submitted visible to ops |
| F12 | Proposal AI evaluation | PARTIALLY_WORKING | Score proposals | Deterministic scoring + ranking tests | Not live-model evaluation | Tests + code | Keep labeled; improve signals | Score stored with adapter label |
| F13 | Shortlist + buyer recommendations | PARTIALLY_WORKING | Ops shortlist → buyer feed | Pages work; buyer1 showed 0 recs | Incomplete commercial journey for buyer1 | Browser metrics | Seed/shortlist demo path | Buyer sees shortlisted offers grouped by need |
| F14 | Negotiations | PARTIALLY_WORKING | Managed threads | Code + UI shells | Empty for audited buyer | Code | E2E open thread | Messages persist with author kinds |
| F15 | Agreements | PARTIALLY_WORKING | Intermediary records | Code + honesty copy | No payment | Code | Keep honesty | Recorded ≠ paid |
| F16 | Commission policies + ledger | PARTIALLY_WORKING | Party-aware fees | Defaults 5%/1.5% seeded; commerce UI; fee preview | No payment capture (by design) | Seed + `/admin/commerce` + code | Keep ledger-only until Paymob | Preview matches posted ledger |
| F17 | Payments / escrow | MISSING | Collect/settle | Not implemented | Entire adapter | Master docs | Do not fake success | Honest “not available” |
| F18 | Notifications | PARTIALLY_WORKING | In-app notices | Schema + match notifications + tests | Browser deep test incomplete | Code/tests | Badge + list smoke | Match creates unread notice |
| F19 | i18n EN/AR + RTL | WORKING | Localized UI | `/ar` title بلينكيرا; `dir=rtl` | Some copy lag | Browser + layout | Keep parity for new keys | Critical flows localized |
| F20 | Nest business API | PARTIALLY_WORKING | Backend owns marketplace | Only `/health` + `/v1/me`; health reports DB missing/auth disabled | Domain modules | API probe | Migrate server actions | Marketplace via Nest with authz |
| F21 | Worker jobs | PARTIALLY_WORKING | Background sync | Category queue worker exists; CI smoke | Not observed running locally this pass | `packages/worker` + CI | Document required Redis | Startup sync succeeds |
| F22 | File storage | MISSING | Attachments | No product file store found | Uploads | Code search | Scope later | Explicit unsupported |
| F23 | Platform admin users/roles/audit | MISSING | Full admin console | Ops ≠ full platform admin | User/role/audit UIs | Route inventory | Separate admin phase | Manage users without SQL |
| F24 | Category admin UI | MISSING | CRUD categories | Seed/catalog sync only | Admin UI | Code | Add ops category manager | Create/edit categories safely |
| F31 | Public provider directory | BROKEN / retired | Browse listed providers | `/providers` hard-redirects to `/account`; `listListedProviderProfiles` unused by UI | Directory UX | Route inventory + [Route and feature inventory](bf215fa6-8e65-4d55-84b1-e89018ad513d) | Restore directory page or remove route | Listed profiles browsable or route gone |
| F32 | Member invite UI | MISSING | Invite teammates | `inviteMemberAction` exists; **no page wires it** | Invite UX | Auth-actions grep | Wire invite form; enforce `member:invite` | Owner/admin can invite from UI |
| F33 | OpenAI multi-req honesty | PARTIALLY_WORKING | Model-owned requirement packs | Items from OpenAI; packs grafted from deterministic | Adapter label integrity | [AI quality audit](46888dd1-3bd0-4045-a262-22135a51413e) | Prompt+validate packs or dual-label graft | `adapter` never implies model-authored packs unless true |
| F25 | SEO metadata | PARTIALLY_WORKING | Titles/descriptions | Locale metadata title/description | No sitemap/robots/OG/canonical found | Layout code | Add SEO pack | Lighthouse SEO basics green |
| F26 | Accessibility | PARTIALLY_WORKING | Usable a11y | Labels present on many forms | Hydration overlays; focus not fully audited; no axe run | Browser | Fix hydration; run axe | Critical paths keyboardable |
| F27 | Dual shell navigation | PARTIALLY_WORKING | Stable dashboard nav | Most marketplace pages on DashboardShell | Ops proposal detail + `/ops` still AuthShell; Menu collapses nav | Browser + code | Finish shell unification | One nav model per role |
| F28 | React hydration stability | BROKEN | Clean render | Dev “1 Issue” hydration errors on SiteHeader, admin, projects | Date/locale or SSR mismatch | Browser overlays | Fix root cause | Zero hydration errors |
| F29 | Softa empty opportunities | WORKING (regressed→fixed) | Listed Softa sees software matches | DB shows 24 matches after list/sync | Earlier empty due to list-after-publish gap | DB verify | Keep sync paths | Softa refresh shows matches |
| F30 | OpenAI live model | NOT_TESTABLE | Live analysis when keyed | Code path exists with Zod validation | No key exercised this pass | Code `ai/src/project-analysis.ts` | Test with sandbox key | Fallback labeled when unavailable |

---

## SOURCE: `ROUTE_INVENTORY.md`

<a id="source-route-inventory-md"></a>

# Blinkera Route Inventory

**Audit date:** 2026-12-02  
**App under test:** `http://localhost:3000` (`@blinkera/web`)  
**Locale prefix:** `/[locale]` where locale ∈ `{en, ar}`  
**Source of truth:** `frontend/src/app/[locale]/**/page.tsx` (no stale `frontend/web` tree present)

Status legend: **Working** | **Partial** | **Broken** | **Inaccessible** | **Untested**

---

## Public / marketing

| Route | Role | Purpose | Data source | Actions | Auth | Authz | Status | Visual | Responsive |
|---|---|---|---|---|---|---|---|---|---|
| `/[locale]` | Public | Marketing homepage | Static + session probe | Join/start CTAs | Public | None | Working (verified EN+AR) | Strong hero; outdated AI honesty copy vs live NLP | Menu hamburger; not fully measured at all breakpoints |
| `/[locale]/how-it-works` | Public | Product explainer | Static i18n | Join CTAs | Public | None | Working (CIP-2) | Compact article | — |
| `/[locale]/for-buyers` | Public | Buyer audience page | Static i18n | Join buyer | Public | None | Working (CIP-2) | Compact | — |
| `/[locale]/for-providers` | Public | Provider audience page | Static i18n | Join provider | Public | None | Working (CIP-2) | Compact | — |
| `/[locale]/about` | Public | About | Static i18n | — | Public | None | Working (CIP-2) | Compact | — |
| `/[locale]/contact` | Public | Contact honesty | Static i18n | Support/join links | Public | None | Working (CIP-2) | No fake mailer | — |
| `/[locale]/faq` | Public | FAQ | Static i18n | — | Public | None | Working (CIP-2) | Compact | — |
| `/[locale]/terms` | Public | Draft terms | Static i18n | — | Public | None | Working (draft labeled) | Compact | — |
| `/[locale]/privacy` | Public | Draft privacy | Static i18n | — | Public | None | Working (draft labeled) | Compact | — |
| `/[locale]/start` | Public | Guided beginner path | Static | Start journey | Public | None | Partial (page exists; deep path not fully E2E'd) | Untested visually this pass | Untested |
| `/[locale]/intake` | Public/auth adjacent | Intake entry | Forms/actions | Begin intake | Mixed | Org later | Untested this pass | — | — |
| `/[locale]/providers` | Signed-in directory | Listed providers | DB | Browse | Required | Session | Working (restored post BL-024) | — | — |

## Authentication

| Route | Role | Purpose | Data source | Actions | Auth | Authz | Status | Visual | Responsive |
|---|---|---|---|---|---|---|---|---|---|
| `/[locale]/login` | Auth | Sign in | Better Auth | Email/password | Public | None | Working (ops + buyer + provider verified) | Clean; hydration error overlay in dev | Forms usable |
| `/[locale]/register` | Auth | Create account | Better Auth | Register | Public | None | Partial (page present; new signup not re-run this pass) | — | — |
| `/[locale]/register/check-email` | Auth | Verify email prompt | Static | Continue | Public | None | Working (surface exists) | — | — |
| `/[locale]/join` | Auth | Intent join (buyer/provider) | Forms | Choose path | Public | None | Working (linked from home) | — | — |
| `/[locale]/account/password` | Auth | Request reset | Better Auth | Submit email | Session/public | None | Untested | — | — |
| `/[locale]/account/password/reset` | Auth | Set new password | Token | Submit | Token | None | Untested | — | — |
| `/[locale]/organizations/invitations/[invitationId]` | Auth | Accept invite | Auth/org | Accept | Session | Invitee | Untested | — | — |

## Hub / account

| Route | Role | Purpose | Data source | Actions | Auth | Authz | Status | Visual | Responsive |
|---|---|---|---|---|---|---|---|---|---|
| `/[locale]/account` | All signed-in | Workspace hub | Orgs + memberships | Enter buyer/provider; create company; sign out | Required | Membership | Working (buyer + provider verified) | Clear role isolation | Menu/top tools |
| `/[locale]/organizations/new` | Buyer/Provider | Create org | DB orgs | Create company | Required | Verified user | Working (provider redirected here when no active org) | Beginner step UI | — |
| `/[locale]/notifications` | All org users | Notification inbox | `notifications` table | Mark/read | Required | Recipient | Partial (code + tests; not browser deep-tested) | — | — |
| `/[locale]/dev/email` | Dev | Local email outbox | Dev store | Inspect messages | Dev-oriented | Should be non-prod | Partial / risk if exposed | — | — |

## Buyer

| Route | Role | Purpose | Data source | Actions | Auth | Authz | Status | Visual | Responsive |
|---|---|---|---|---|---|---|---|---|---|
| `/[locale]/projects` | Buyer | Project list | `listProjects` | Open/create | Required | `project:read` + customer org | Working (demo buyer: 2 projects) | DashboardShell; hydration error on list | Nav behind Menu |
| `/[locale]/projects/new` | Buyer | Create project | Server action → DB | Submit brief | Required | `project:create` | Partial (page exists; create not re-run this pass) | — | — |
| `/[locale]/projects/[projectId]` | Buyer | Project detail + analysis + requirements pack | projects/analysis/requirements | Accept/reject items; send to ops; status | Required | Org ownership | Working (verified multi-need pack + deterministic analysis label) | Dense but clear | — |
| `/[locale]/projects/[projectId]/edit` | Buyer | Edit draft brief | projects | Save | Required | `project:update` | Partial (link present) | — | — |
| `/[locale]/clarifications` | Buyer | Answer ops clarification requests | requirements clarifications | Answer | Required | Customer org | Partial (implemented; not browser deep-tested) | Migrated to DashboardShell | — |
| `/[locale]/recommendations` | Buyer | Shortlisted proposals by need | proposals ranking/shortlist | View | Required | Customer org | Partial (0 recs for buyer1; UI loads) | Grouped pack intent | — |
| `/[locale]/negotiations` | Buyer | Negotiation threads | negotiations | Open thread | Required | `negotiation:read` | Partial (shell migrated; empty for buyer1) | — | — |
| `/[locale]/negotiations/[threadId]` | Buyer | Thread messages | negotiations | Post message | Required | Thread membership | Partial | — | — |
| `/[locale]/agreements` | Buyer | Recorded agreements | agreements | View | Required | `agreement:read` | Partial (shell migrated; empty for buyer1) | — | — |

## Provider

| Route | Role | Purpose | Data source | Actions | Auth | Authz | Status | Visual | Responsive |
|---|---|---|---|---|---|---|---|---|---|
| `/[locale]/provider` | Provider | Company profile | provider profiles | Save; list/unlist | Required | `provider:manage` | Working (Softa listed in DB; page DashboardShell) | — | — |
| `/[locale]/opportunities` | Provider | Matched opportunity inbox | matches + sync-on-list | Open | Required | `opportunity:respond` | Working (provider1: 21 matches; Softa DB: 24) | Metrics + empty guidance | Nav Menu |
| `/[locale]/opportunities/[opportunityId]` | Provider | Public brief + draft proposal | matches + proposals | Save draft | Required | Match ownership | Working (DashboardShell) | Form-heavy | — |
| `/[locale]/proposals` | Provider | Proposal list | proposals | Open | Required | Provider org | Working (DashboardShell) | — | — |
| `/[locale]/proposals/[proposalId]` | Provider | Proposal detail + negotiation | proposals/negotiations | Submit/withdraw/post | Required | Ownership | Working (DashboardShell) | — | — |

## Operations / platform staff

| Route | Role | Purpose | Data source | Actions | Auth | Authz | Status | Visual | Responsive |
|---|---|---|---|---|---|---|---|---|---|
| `/[locale]/ops` | Ops entry | Staff portal / gate | Session + platform membership | Sign in / redirect `/admin` | Required for desk | Platform membership | Working gate; **exposes local ops credentials when `NODE_ENV !== 'production'`** | AuthShell | — |
| `/[locale]/admin` | Ops | Operations desk | projects/opportunities | Review queue; open posts | Required | Platform perms | Working (20 published shown); **React hydration error** | Dense card list; nav via Menu | — |
| `/[locale]/admin/opportunities` | Ops | Opportunity packs | opportunities | Open/prepare/publish | Required | `opportunity:*` | Working (large pack list verified) | Dense | — |
| `/[locale]/admin/opportunities/[opportunityId]` | Ops | Opportunity detail | opportunities/matches | Publish/manage | Required | Platform | Partial (code; not deep-clicked this pass) | — | — |
| `/[locale]/admin/proposals` | Ops | Proposal inbox | proposals | Review offer | Required | `proposal:*` | Working (large inbox snapshot) | Dense | — |
| `/[locale]/admin/proposals/[proposalId]` | Ops | Evaluate/shortlist/negotiate/ledger | proposals/negotiations/commerce | Score, shortlist, agreement, ledger | Required | Platform | Partial (**still AuthShell**; fee preview added) | Shell inconsistency | — |
| `/[locale]/admin/commerce` | Ops | Commission policies | commerce policies | Create policy | Required | `commerce:manage` | Working (1 provider + 1 buyer policy metrics verified) | Clear honesty copy | — |

## Nest API (not Next routes)

| Route | Role | Purpose | Status |
|---|---|---|---|
| `GET /health` | Public | API health | Working — returns `database: missing`, `auth: disabled` |
| `GET /v1/me` | Session | Current user | Present; Nest marketplace domains largely **missing** |

## Python NLP

| Route | Purpose | Status |
|---|---|---|
| `GET /health` | Model health | Working (`blinkera-nlp-category-v2`) |
| `POST /v1/analyze/project` | Project analysis | Working (10 scenarios exercised) |
| `POST /v1/admin/retrain` | Retrain model | Untested this pass |

## Counts

- Next page routes inventoried: **35** unique page modules under `frontend/src/app/[locale]`
- Nest controllers: **2**
- NLP HTTP endpoints: **3**

---

## SOURCE: `DESIGN_SYSTEM.md`

<a id="source-design-system-md"></a>

# Blinkera Design System

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) · ADR [0006](docs/architecture/adr/0006-design-system.md)

## Direction

Marketplace clarity with **Blinkera identity**. Light soft-green canvas, white feed cards, forest-green actions, strong title hierarchy. Signed-in shells should feel like a living platform — not a printed document, and **not** another marketplace’s color palette.

## Constraints (hard)

- No oversized auth/marketing panels.
- No “Back to site” / Home clutter on auth — logo returns home.
- Language: one-click text toggle (`العربية` / `English`), not dropdown chrome.
- No fake metrics, badges, or social login buttons.
- Prefer logical CSS (`ps`/`pe`/`text-start`) for RTL.
- Keep Blinkera forest green (`#0f5c4c` / `#1a8f74`) — do not adopt competitor greens.

## Tokens (live in `frontend/src/app/globals.css`)

| Token | Value | Use |
|---|---|---|
| `--color-ink` | `#0b0b0b` | Primary text |
| `--color-muted` | `#5c5c5c` | Secondary text |
| `--color-line` | `#dde5e1` | Borders |
| `--color-canvas` | `#f4f7f5` | Page background |
| `--color-paper` | `#ffffff` | Cards / sidebar |
| `--color-accent` | `#0f5c4c` | Brand / primary CTA |
| `--color-accent-bright` | `#1a8f74` | Highlights / active nav |
| `--radius-sm` / `--radius-md` / `--radius-pill` | `8px` / `12px` / `999px` | Controls / cards / buttons |
| `--shadow-panel` | soft emerald-neutral shadow | Elevated cards |

## Typography

- Product UI (dashboards): DM Sans / IBM Plex Arabic — **bold titles**, muted meta
- Marketing Latin display: Syne (`--font-syne`) on public brand surfaces only
- Auth titles: ~1.55rem
- Feed card titles: ~1.2rem bold

## Layout

- Dashboard: light sidebar (~232px) + soft green-grey canvas
- Content width inside shell: max ~1180px
- Feed cards: white on canvas, clear status → title → meta → action
- Filters: compact horizontal bar on desktop

## Components

- `DashboardShell` — light rail + topbar + content
- `AuthShell` / `MarketingShell` — public surfaces
- Buttons: pill `.primary` (forest green) / `.ghost` (outline)
- Forms: `.field`, `.ops-req-form` filter bars
- Lists: `.ops-mini-card`, `.ops-work-card`, `.dash-metric-card`

## RTL / LTR

- `dir` from locale in `[locale]/layout.tsx`
- Use logical properties; verify lists, nav tools, and tables in Arabic

## Migration note

ADR 0006 allows incremental shadcn/Radix later. Do not introduce a second component library while tightening the marketplace shell.

---

## SOURCE: `docs/progress/IMPLEMENTATION_LOG.md`

<a id="source-docs-progress-implementation-log-md"></a>

# IMPLEMENTATION_LOG

## 2026-11-30 — Proposal evaluation + ops shortlist

### Completed
- Domain: `proposal-scoring.ts` (deterministic_dev, weights sum 100), evaluate/shortlist transition helpers, platform permissions `proposal:evaluate` / `proposal:shortlist`
- Persistence: migration **0006** `proposal_evaluations` + `proposal_shortlists`; event types `evaluated` / `shortlisted`
- Database: `evaluateProposalForOps`, `shortlistProposalForOps`, `getProposalForOps`
- Admin UI: `/admin/proposals/[proposalId]` review, score table, shortlist reason form; list/opportunity links
- Flash i18n keys for evaluate/shortlist (`FormMessage` resolves `flash.*`)

### Verified
- Vitest: `proposal-scoring`, `proposals` lifecycle (+ existing auth/opportunity suites)
- Typecheck: `@blinkera/domain`, `@blinkera/database`, `@blinkera/web`

### Exact next task
Wire negotiation/agreements after recommendations; persist AI usage records; complete live OpenAI SDK adapter when credentials exist.

## 2026-11-30 — Commission policies + financial ledger

### Completed
- Domain `commerce.ts`: decimal-safe minor-unit math; 10% of EGP 100000 → 10000 commission / 90000 net
- Migration **0008** `commission_policies` + `financial_ledger_entries`
- Ops `/admin/commerce` policy create/list; post ledger from recorded agreement (no payment claim)

### Verified
- Vitest commerce; migration applied; database typecheck

### Exact next task
Provider/customer negotiation posts; payment adapter boundary without fake success; Nest incremental modules.

## 2026-11-30 — Negotiation threads + agreement records

### Completed
- Domain negotiations/agreements + RBAC; migration **0007**
- Ops: open thread, post messages, draft/record agreements on `/admin/proposals/[id]`
- Customer `/agreements` (tenant-scoped); honest intermediary disclosure (no e-sign claim)

### Verified
- Migration applied; vitest negotiations/auth/AI; domain/database/web typecheck

### Exact next task
Provider/customer negotiation posting; commission/ledger foundation; live OpenAI adapter when keyed.

## 2026-11-30 — Customer projects next-action

### Completed
- `/projects` attention list for draft/awaiting_review, per-status next-action copy, recommendations banner when shortlists exist

### Exact next task
Negotiation threads linked to shortlisted proposals; agreement records without e-sign claims.

## 2026-11-30 — AI adapter boundary + flash i18n

### Completed
- Package `@blinkera/ai`: config, usage recorder, `analyzeProjectRequest` (deterministic default; OpenAI missing-key fallback labeled; refuses fabricated live output when key present but adapter unwired)
- Project submit analysis routes through `@blinkera/ai`
- Workspace/admin/proposal action flashes use `flash.*` keys (EN/AR)

### Verified
- Vitest AI + scoring suites; `@blinkera/ai` / database / web typecheck

## 2026-11-30 — Customer recommendations from shortlist

### Completed
- `listCustomerRecommendations` (tenant-scoped to active org projects; shortlisted only)
- `/[locale]/recommendations` comparison table + honesty copy; project detail link; customer nav
- Migration **0006** applied locally

### Verified
- Web + database typecheck; scoring/proposal unit tests

## 2026-11-30 — Phase 1 UX: landing + design tokens + project entry

### Completed
- Design tokens: accent teal, motion reveals, landing section/FAQ primitives
- Conversion landing (`/[locale]`): clear CTAs, value props, honest analysis disclosure, trust, FAQ
- Marketing/hub/customer nav: Submit project, Become provider, Describe need → `/intake`
- New project page: wizard steps, placeholders, intake cross-link (still real `createProjectAction`)

### Verified
- `@blinkera/web` typecheck pass
- Browser: `/en` hero + CTAs render

### Exact next task
Polish customer projects list empty states; then proposal evaluation slice (NEXT_TASKS) / real AI adapter boundary.

## 2026-11-30 — Full web bilingual UI (AR + EN)

### Completed
- `next-intl` with locale prefix `/en` and `/ar`, RTL for Arabic (`dir=rtl`, Noto Sans Arabic)
- Message catalogs `apps/web/messages/{en,ar}.json` covering shells, auth, hub, projects, opportunities, proposals, provider, admin
- All customer/provider/ops/auth pages under `app/[locale]/` use `getTranslations` + locale-aware `Link`
- Language switcher in header; localized server redirects

### Verified
- `/ar` Arabic + RTL; `/en` English + LTR; `/ar/login` Arabic form labels
- `@blinkera/web` typecheck clean

### Exact next task
Deterministic proposal scoring + admin shortlist (no auto-award). i18n not pushed unless requested.

## 2026-11-30 — Opportunity publish + proposal submission (browser-verified)

### Completed
- Migration **0005** proposals / proposal_versions / proposal_events
- Provider proposal draft, submit, withdraw + `/proposals` UI
- Admin prepare/publish already present; seeded platform org + listed Cairo Cartons provider
- Admin proposal list `/admin/proposals` and proposals section on opportunity detail
- Customer UI no longer offers premature `Mark active` (publication sets active)

### Browser verification
- Prepared and published Export cartons → 1 match (Cairo Cartons)
- Cairo Cartons saved draft then submitted proposal (`EGP 38000.00`)
- Admin opportunity shows `Cairo Cartons · submitted · v1`

### Exact next task
Deterministic proposal scoring + admin shortlist (no auto-award).

## 2026-11-30 — Phase 0 inspection + Phase 1 architecture pack

### Completed
- Full repository inspection against the managed brokerage directive  
- Archived prior shorter directive as `docs/prompts/blinkera-master-engineering-directive.v1-marketplace-slice.md`  
- Published PRD, architecture overview, domain model, ERD, RBAC matrix, API architecture, AI architecture, payment flows, threat model  
- ADRs 0004–0008 resolving NestJS/Prisma/Tailwind/RBAC/opportunity conflicts  
- Progress files: PROJECT_STATUS, NEXT_TASKS, REQUIREMENTS_CHECKLIST, REPOSITORY_INSPECTION  

### Files created (documentation)
- `docs/progress/REPOSITORY_INSPECTION.md`  
- `docs/progress/PROJECT_STATUS.md`  
- `docs/progress/NEXT_TASKS.md`  
- `docs/progress/IMPLEMENTATION_LOG.md`  
- `docs/progress/REQUIREMENTS_CHECKLIST.md`  
- `docs/product/PRD.md`  
- `docs/architecture/ARCHITECTURE_OVERVIEW.md`  
- `docs/architecture/DOMAIN_MODEL.md`  
- `docs/architecture/ERD.md`  
- `docs/architecture/RBAC_MATRIX.md`  
- `docs/architecture/API_ARCHITECTURE.md`  
- `docs/architecture/DECISIONS.md`  
- `docs/architecture/adr/0004-*.md` … `0008-*.md`  
- `docs/ai/AI_ARCHITECTURE.md`  
- `docs/payments/PAYMENT_FLOWS.md`  
- `docs/security/THREAT_MODEL.md`  

### Tests / builds
- Documentation-only segment: no application behavior change yet in this log entry. Phase 2 scaffold verification recorded in the following entry when executed.

### Decisions
- NestJS API target; Drizzle retained; Better Auth retained; Tailwind incremental; project/opportunity separation  

### Known issues
- Docker unavailable  
- Master directive file replacement may be a structured copy plus archive of v1  

### Exact next task
- Scaffold NestJS `apps/api` with health check and workspace wiring  

## 2026-11-30 — Phase 2 start: NestJS API scaffold

### Completed
- Created `apps/api` NestJS application (`@blinkera/api`) with `/health` endpoint  
- Wired `@blinkera/domain` into the health payload (organization role model)  
- Added API unit test, `tsc` build, `tsx` start/dev, and `smoke:health` script  
- Root scripts: `dev:api`, `build:api`, `start:api`; `build` and `test` include API  
- Documented `API_PORT` in `.env.example`  

### Verification
- `pnpm --filter @blinkera/api typecheck|test|build|lint` passed  
- `pnpm --filter @blinkera/api smoke:health` returned `{"status":"ok","service":"blinkera-api",...}`  
- Root tests: 7 files / 25 tests (tests/) + 1 API test  
- `pnpm run build:web` passed  
- `pnpm run typecheck` passed after API addition  

### Limitations
- API has no business modules, auth guards, or OpenAPI yet  
- API `start` uses `tsx` so workspace TypeScript packages resolve; compiled `node dist` cutover is later  
- Docker / Compose / Redis smoke still unverified  
- Tailwind UI package and `apps/worker` Nest cutover not started  

### Exact next task
- Add NestJS config module + session auth guard boundary (Better Auth) without migrating all routes yet  

## 2026-11-30 — Customer submit → deterministic analysis → approve

### Completed
- Domain project statuses expanded through `submitted` / `under_analysis` / `awaiting_review` / `needs_clarification` / `approved`
- `buildDeterministicProjectAnalysis` labeled `deterministic_dev` (explicitly not live AI)
- Tables `project_analyses` + `project_analysis_items` (migration `0003_project_analysis.sql`)
- DB services: `submitProjectForAnalysis`, `decideProjectAnalysisItem`, `approveProjectAnalysis`, `readLatestProjectAnalysis`
- Web project detail: submit, accept/reject items, approve analysis
- Integration + unit tests updated for the new flow

### Verification
- `pnpm test` → 27 root + 3 API tests passed
- `pnpm run typecheck` / `lint` / `build` passed

### Non-claims
- Not live AI; adapter is deterministic development only
- Approving analysis does not publish an opportunity

### Exact next task
- Opportunity prepare/publish + deterministic provider matching + admin/provider UI

## 2026-11-30 — Opportunity prepare/publish/match slice

### Completed
- `organization.kind` (`customer|provider|platform`) + platform permission checks
- Domain: opportunity statuses + deterministic eligibility matching
- Tables: `opportunities`, `opportunity_matches`, `opportunity_events` (migration `0004`)
- Services: prepare from approved project, publish, match listed providers by category, provider inbox isolation
- Web: `/admin`, `/admin/opportunities/[id]`, `/opportunities/[id]`
- Unit + integration tests for matching and cross-tenant denial

### Verification
- Root tests 31 + API 3; typecheck/lint/build passed

### Non-claims
- No proposals yet; no live AI; no notification delivery; admin requires platform org membership

### Exact next task
- Proposal submission/revision against published matched opportunities

## 2026-11-30 — Fix API smoke after auth/config wiring

### Cause
- `tsx`/esbuild does not emit Nest decorator metadata, so constructor DI for `ApiConfigService` returned HTTP 500 on `/health`.
- Smoke created the app without Swagger setup from `main.ts`, so `/docs` returned 404.

### Fix
- Explicit `@Inject(...)` on Nest constructors used under `tsx`.
- Shared `createBlinkeraApiApp()` bootstrap registers OpenAPI for both `main` and smoke.

### Verification
- `pnpm --filter @blinkera/api typecheck|test|smoke:health` passed.
- Smoke: health `ok`, `/v1/me` → 503 when auth/db unset, `/docs` → 200.

---

## SOURCE: `QUALITY_REPORT.md`

<a id="source-quality-report-md"></a>

# Blinkera Quality Report

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md)

## Environment notes

- App: `@blinkera/web` (Next) on Vercel `frontend` rootDirectory
- Quality gate: `pnpm run check` (lint + typecheck + vitest + build)
- Playwright smoke: **not present** (BL-012 OPEN)
- Lighthouse / axe: **not measured this cycle** (BL-020 / BL-017 OPEN)

## Known blockers (honest)

- Interim Next server actions → `@blinkera/database` BFF
- Nest marketplace modules not migrated (`health`, `me` only)
- Paymob / live payments not configured
- Production email provider may be absent
- OpenAI optional; deterministic/NLP fallbacks must stay labeled

## Security snapshot

- Watch items: Nest public readiness, IDOR suite depth, never expose staff passwords in production HTML
- `/dev/email` must remain gated / `notFound` when disabled

### Authz / architecture findings (2026-12-02)

Evidence: [Audit authentication](d2cd48ec-a270-4b6f-a0ad-505e262a5db2), [Explore architecture](23158880-95b9-4126-91ea-213666c7b12d)

| Severity | Finding | Action |
|---|---|---|
| **P0** | Sandbox payment action auto-confirms via `processSandboxWebhook` after create | **Fixed BL-026** — create stays PENDING; confirm/webhook require `BLINKERA_SANDBOX_AUTO_CONFIRM=true` and never in production |
| **P0** | Many server actions only `requireUser` / verified session; rely on DB `authorize*` alone | **Fixed BL-027** — CFM finance/ops/support mutations use matching workspace guards before DB authorize |
| **P1** | Nest is thin (`health` + `/v1/me`); marketplace authz is Next BFF + `database/src/access.ts` only | Incremental Nest migration; don’t expose Nest as full API yet |
| **P1** | Staff nav not role-aware (finance/support/CEO see ops links); finance UI shows unlock controls needing `chat:unlock` | **Fixed BL-028** — role-resolved staffMode + finance nav without `/admin*`; unlock UI ops-only |
| **P1** | `database` → `@blinkera/ai` dependency inversion; frontend ~69 `@blinkera/database` imports | Track under CIP-5 Nest/BFF unwind |
| **P1** | No finance/support invite/seed path; invite contract limited to admin/member | **Fixed BL-029** — BA roles + seed seats + platform invite roles + account invite UI |
| **P2** | Local staff credential prefill when `NODE_ENV !== production` | Keep prod-safe; avoid on shared staging |

## Visual review (CIP-2)

| Route | Check | Result |
|---|---|---|
| `/en/how-it-works` | Desktop layout | **Pass** — 200; compact article + CTAs; footer company links present |
| `/ar/for-buyers` `/en/terms` `/ar/privacy` `/en/faq` | HTTP | **Pass** — all 200 |
| `/ar/login` | Compact card | **Pass** — quiet AuthShell retained (no split panel) |

## BL-029 verification (2026-12-02)

| Check | Result |
|---|---|
| Seed seats | **Pass** — `db:seed-platform-owner` creates `finance@` + `support@` with roles finance/support |
| Invite contract | **Pass** — platform roles include finance/support; tenant limited to admin/member (`tests/invitation-roles.test.ts`) |
| Better Auth AC | **Pass** — `blinkeraOrgRoles` registers finance/support |
| Live finance seat | **Pass** — login → Enter finance desk → `/en/finance`; nav omits `/admin*` |
| RTL | **Pass** — `/ar/finance` Arabic UI + finance-only nav |
| Mobile | **Pass** — finance workspace screenshot at 390×844 |
| Unlock hidden for finance | **Pass** — no unlock policy section on finance page |
| Typecheck + web build | **Pass** |

## BL-028 verification (2026-12-02)

| Check | Result |
|---|---|
| Finance nav omits ops-only routes | **Pass** — `/admin`, `/admin/opportunities`, `/admin/commerce` absent (`platformStaffNavByMode.finance` + DashboardShell) |
| Role resolver | **Pass** — `resolvePlatformStaffNavMode` unit coverage for owner/finance/support/member |
| Unlock UI | **Pass** — finance page unlock policy section ops-only; message unlock controls ops-only |
| Staff pages use resolved mode | **Pass** — finance/inbox/audit/disputes/CEO/ticket detail |
| Typecheck + web build | **Pass** |

## BL-027 verification (2026-12-02)

| Check | Result |
|---|---|
| Finance mutations BFF-gated | **Pass** — policies, overrides, payouts, refunds, reconciliation, transaction/milestone transitions, sandbox confirm use `requirePlatformFinanceWorkspace` |
| Support/ops mutations BFF-gated | **Pass** — ticket transition, ops conversations, SLA, disputes open/archive use support/ops guards; chat unlock requires ops |
| UI alignment | **Pass** — finance unlock policy + message unlock controls hidden without ops; transaction staff controls role-gated |
| Auth redirects | **Pass** — `/en|/ar/finance` and `/en/transactions/demo` → 307 unauthenticated |
| RTL / mobile | **Pass** — `/ar/login` `dir=rtl`; mobile 390×844 screenshot compact |
| Typecheck + web build | **Pass** |

## BL-026 verification (2026-12-02)

| Check | Result |
|---|---|
| Create intent no longer auto-succeeds | **Pass** — `createSandboxPaymentAction` records PENDING + `payment_intent_created` audit only |
| Confirm gated by env helper | **Pass** — `confirmSandboxPaymentAction` + `processSandboxWebhook` require `sandboxPaymentConfirmEnabled()` |
| Production hard-off | **Pass** — helper false when `NODE_ENV=production` even if flag true (`tests/server-env.test.ts`) |
| Webhook route gate | **Pass** — live `POST /api/payments/sandbox/webhook` → **403** `sandbox_confirm_disabled` (local dev, flag false) |
| Transaction UI honesty | **Pass** — create vs confirm split; confirm controls only when flag on; EN/AR strings |
| Typecheck + web build | **Pass** — `@blinkera/web` / `database` / `config` typecheck; `next build` green |
| Unit tests | **Pass** — env gate + webhook rejection (`tests/server-env.test.ts`, `tests/cfm-support-payments.test.ts`) |

## Test posture

- Domain/unit suites under `tests/` (including CFM progressive tiers + sandbox confirm gate)
- API package has Nest unit tests for thin surface
- Do not delete failing tests to greenwash — fix or document

## Remaining risks

1. Design inconsistency across older desk pages (ops density)
2. Incomplete E2E coverage for shortlist → buyer recommendations
3. Architecture drift while BFF remains
4. Legal pages are **draft product copy**, not counsel-approved
5. BL-030 Nest/BFF unwind still OPEN

## CIP-2 exit criteria

- Public pages live EN+AR
- Design system doc committed
- Auth remains compact (no split hero)
- `pnpm` focused typecheck/lint for touched packages
- Master execution updated with evidence

---

## SOURCE: `AI_QUALITY_REPORT.md`

<a id="source-ai-quality-report-md"></a>

# Blinkera AI Quality Report

**Audit date:** 2026-12-02  
**Services:** Python NLP `http://127.0.0.1:8100` (`blinkera-nlp-category-v2`), adapters in `ai/src/project-analysis.ts`, domain deterministic analysis, proposal scoring in domain.

## Adapter inventory (verified from code + runtime)

| Adapter | Type | Validation | Honesty | Runtime this audit |
|---|---|---|---|---|
| `deterministic_dev` | Heuristic / labeled structured fallback | Domain builders + Zod on AI path | Explicitly labeled | Used on demo buyer project UI |
| `python_nlp` | Local TF-IDF + Logistic Regression + rule NLP | Pydantic response + TS Zod parse | Adapter field `python_nlp` | Health OK; 10 analyze calls executed |
| `openai` | Real model when `OPENAI_API_KEY` set | Zod; fallback to deterministic if missing/fail | Fallback labeled | **NOT_TESTABLE** (no key exercised) |

**Important:** Homepage copy still says only deterministic analyzer runs — **outdated** relative to live NLP service.

Raw scenario summary file: `screenshots/ai-nlp-scenarios.json`

---

## Controlled NLP scenarios (`POST /v1/analyze/project`)

Request shape: `{ name, objective, budget, deadline }`

| # | Scenario | Primary category | Confidence | Completeness | Requirement pack quality | Notes |
|---|---|---|---|---|---|---|
| 1 | Software SaaS doctor booking | `software-development` ✓ | **0.095** | 43 | Includes software + legal (ok) + **manufacturing/packaging/construction** ✗ | Low confidence; noisy pack |
| 2 | Ecommerce furniture | `digital-marketing` ~ | 0.068 | 57 | Marketing+logistics ok; **construction/recruitment/manufacturing** noise | Missed ecommerce/software primary |
| 3 | Clothing manufacturing | `manufacturing` ✓ | 0.079 | 71 | Manufacturing+packaging+logistics ok; construction/equipment weaker | Better than others |
| 4 | Cafe marketing | `digital-marketing` ✓ | 0.124 | 57 | Marketing ok; manufacturing/construction noise | |
| 5 | Hotel renovation | `construction` ✓ | 0.088 | 57 | Construction ok; software/manufacturing noise | |
| 6 | Accounting | `accounting` ✓ | 0.136 | 57 | Accounting ok; manufacturing/packaging noise | |
| 7 | Steel/aluminum sourcing | `raw-materials` ✓ | 0.078 | 57 | Raw materials ok; construction/manufacturing noise | |
| 8 | Warehousing/last-mile | `logistics` ✓ | 0.083 | 57 | Logistics ok; marketing/manufacturing noise | |
| 9 | GTM consulting | `consulting` ✓ | 0.123 | 29 | Consulting ok; manufacturing/construction noise | Low completeness |
| 10 | Vague “help with business” | `other` ✓ | 0.081 | **14** | Generic pack (other/consulting/…) | Correctly incomplete |

### Observed failure modes

1. **Always returns ~5 suggested requirements** even when unjustified → treats optional categories as needed.
2. **Category confidence chronically low** (~0.07–0.14) → ranking signals weak for ops.
3. **Physical categories over-suggested** (construction/manufacturing) into digital briefs.
4. **Ecommerce misclassified** toward marketing rather than software/ecommerce stack.
5. **Homepage honesty drift** vs actual NLP availability.
6. **Requirement `confidence` floored to ≥35** in Python NLP while model probability is ~0.08–0.12 — overstates certainty ([AI quality audit](46888dd1-3bd0-4045-a262-22135a51413e)).
7. **OpenAI path grafts deterministic `suggestedRequirements`** while `adapter: 'openai'` — multi-need pack is heuristics mislabeled as model output (same source).
8. Clarification is **ops-authored / heuristic questions**, not a generative clarification chat — do not market as AI Q&A.
### Positive behaviors

1. Primary category often directionally correct for clear industry language.
2. Vague input gets low completeness + `other`.
3. Adapter identity is labeled; schema validates.
4. OpenAI missing key falls back with explicit message (code path).

---

## In-app analysis (buyer project)

- Project `Doctor appointment booking platform #51` showed analysis labeled **`deterministic_dev`** (demo seed path), with confirmed facts from brief and pending suggestions for ops.
- Multi-requirement pack present (software, UI/UX, digital marketing, legal) — closer to vision than noisy NLP packs above.

---

## Proposal evaluation AI

- Deterministic proposal scoring/ranking exists (`packages/domain`, `database/src/proposal-ranking.ts`) with unit tests.
- Not a generative “best provider” claim; ops shortlist remains human.
- **Do not** market as live LLM evaluation unless adapter is OpenAI and labeled.

---

## Recommendations (priority)

1. **Retrain + constrain** requirement pack generation (max relevant; confidence threshold; disallow unrelated physical categories for software briefs).
2. Fix ecommerce/software dual classification.
3. Update marketing/home AI honesty to reflect active adapter (`python_nlp` / `openai` / deterministic).
4. Add golden-set regression tests for the 10 scenarios above in CI (NLP optional job).
5. Keep human approval gates; never auto-award.

---

## What was not claimed

- No invented OpenAI outputs.
- No claim that NLP equals production-grade LLM understanding.
- No claim of WCAG or Lighthouse AI scores.

---

## SOURCE: `QA_AUDIT_REPORT.md`

<a id="source-qa-audit-report-md"></a>

# Blinkera QA Audit Report

**Date:** 2026-12-02  
**Auditor role:** Independent Senior QA / Architecture / Security / Product / UI review  
**Scope:** Existing Blinkera application as implemented in this repository + local running services  
**Mode:** Audit-first — **no broad redesign implemented**

Companion docs: `ROUTE_INVENTORY.md`, `FEATURE_MATRIX.md`, `USER_JOURNEY_RESULTS.md`, `UI_UX_AUDIT.md`, `SECURITY_AUDIT.md`, `AI_QUALITY_REPORT.md`, `BLINKERA_IMPROVEMENT_BACKLOG.md`, `QA_TEST_STRATEGY.md`, `screenshots/`

---

## 1. Executive summary

Blinkera is a **credible early brokerage MVP**, not production-ready. Core domain slices exist and many are **server-authz backed**: Better Auth, org tenancy, buyer projects + multi-requirement packs, ops prepare/publish, provider listing/matching, proposals, deterministic scoring, commerce ledger honesty, EN/AR.

The product **does not yet complete** a clean end-to-end commercial loop for a fresh user without demo seed crutches. Nest is a stub relative to system design. NLP is real but noisy. UI workspaces are inconsistent and currently polluted by React hydration errors. Payments, platform admin, file storage, and full SEO are missing.

**Overall health: Amber — functional core, incomplete brokerage loop, quality/UX risks before scale.**

---

## 2. Overall product assessment

| Dimension | Grade | Notes |
|---|---|---|
| Product completeness | Partial | Vision path sketched; awards/payments/admin thin |
| Feature functionality | Mixed | Many WORKING/PARTIAL; few outright BROKEN pages |
| E2E journeys | Incomplete | Seeded segments work; full loop not closed |
| UI/UX | Uneven | Strong marketing; dense ops; nav confusion |
| AuthN/Z + tenancy | Fundamentally sound with gaps | Server helpers present; IDOR suite incomplete |
| AI quality | Early | Deterministic honest; NLP live but over-suggests |
| Architecture | Interim smell | Next BFF → DB; Nest not ready; DB→AI smell documented |
| Tests | Decent unit/integration; weak E2E browser | CI exists |
| Security posture | Acceptable for local MVP | Credential exposure in non-prod ops page; Nest unready |

---

## 3. Architecture findings

**Verified topology**

- `frontend/` Next.js App Router + next-intl + server actions  
- `backend/` Nest with `/health`, `/v1/me` only  
- `ai/` TS adapters + `ai/python` FastAPI NLP  
- `database/` Drizzle + ~20 migrations + repositories  
- `packages/` auth, config, contracts, domain, worker  

**Boundary violations / smells (documented & confirmed)**

1. Frontend owns marketplace business rules via `@blinkera/database` (interim exception).  
2. Database layer imports `@blinkera/ai` for analysis submit.  
3. Nest health: `database: missing`, `auth: disabled`.  
4. Worker exists for category sync; not observed as long-running dependency of web path.

**Duplicates:** No live `frontend/web` tree on disk (stale index noise only).

---

## 4. Feature completeness snapshot

From `FEATURE_MATRIX.md` (approx.):

- **WORKING:** login (seeded), org hub, buyer project detail packs, ops publish state, provider matching (listed), commerce policy UI/seed, i18n base, matching sync-on-list  
- **PARTIALLY_WORKING:** analysis adapters, clarifications, proposals E2E, recommendations, negotiations/agreements, Nest, worker, SEO metadata, notifications  
- **BROKEN:** hydration stability (dev), some UX flows (active org deep-link)  
- **MISSING:** payments/escrow, platform admin console, category admin UI, audit logs, file storage, Playwright E2E  

Exact counts in final summary section.

---

## 5. User journey results

See `USER_JOURNEY_RESULTS.md`.

- Buyer: **PARTIAL** (projects/analysis ok; recommendations empty; payments missing)  
- Provider: **PARTIAL** (matches work after workspace select; proposal E2E thin)  
- Ops: **PARTIAL** (desk/inbox/commerce work; hydration; AuthShell leftovers)  
- Platform admin: **FAIL / MISSING**

---

## 6. AI quality findings

See `AI_QUALITY_REPORT.md`.

- NLP service healthy; 10 scenarios executed with **real** responses.  
- Primary category often ok; **requirement packs noisy**; confidence ~0.07–0.14.  
- Demo UI analysis labeled deterministic — honest.  
- OpenAI path **NOT_TESTABLE** this pass.  
- Home AI copy outdated vs live NLP.

---

## 7. Security findings

See `SECURITY_AUDIT.md`.

Highest practical issues: **unauthenticated `/dev/email` when outbox flag is on (P1)**; org-kind not enforced in `authorizeOrganizationAction`; non-prod ops credential rendering; Nest auth/DB unreadiness; incomplete IDOR automation; preserve payment honesty.

Follow-up enrichment from parallel audits: [AI quality audit](46888dd1-3bd0-4045-a262-22135a51413e), [Route and feature inventory](bf215fa6-8e65-4d55-84b1-e89018ad513d), [Architecture and stack audit](b2b2e62b-535e-42c2-8c31-d20c5c77db22), [Security and authz audit](9df3e9ef-3725-4507-9422-31bf31976989).
Positive: org/platform authorization helpers used widely; buyer blocked from ops desk; matched-only provider inbox.

---

## 8. UI/UX findings

See `UI_UX_AUDIT.md`.

Priorities: hydration overlays, shell unification, desktop nav visibility, ops density, active-org friction, AI honesty copy.

Screenshot: `screenshots/public/home-en-desktop.png` (additional PNGs blocked when browser window hidden).

---

## 9. Responsive findings

- Mobile emulation exercised briefly; full 4-viewport screenshot matrix incomplete.  
- Arabic homepage RTL verified structurally.  
- Workspaces appear Menu-first; desktop sidebar behavior needs CSS verification after hydration fix.

---

## 10. Performance and SEO

| Item | Result |
|---|---|
| Lighthouse | **Not run** — no fabricated scores |
| `force-dynamic` | Many workspace pages — expected for auth data; hurts caching |
| Metadata | Locale title/description present |
| Sitemap/robots/OG/canonical | **Not found** |
| Bundle analysis | Not run |
| Nest latency | N/A for marketplace (BFF path) |

---

## 11. Major risks

1. Shipping dual API surfaces (Next BFF vs Nest stub) without parity.  
2. Marketing/AI honesty drift.  
3. NLP over-matching providers into wrong categories.  
4. UX trust eroded by hydration errors.  
5. Incomplete shortlist→buyer decision loop.  
6. Any staging deploy with `NODE_ENV=development` exposing ops passwords.

---

## 12. Evidence and limitations

**Executed**

- Docs + repo inspection  
- Browser journeys: home EN/AR, login, ops desk/opportunities/proposals/commerce, buyer account/projects/detail, provider account/opportunities, authz denial  
- NLP 10-scenario API tests  
- Softa match count via DB  
- Health probes for web/API/NLP  
- Unit test file inventory + commerce-fees previously green  

**Not executed / blocked**

- Softa interactive login  
- OpenAI live  
- Lighthouse / axe full  
- Full Playwright  
- Payment provider  
- Exhaustive IDOR  
- Many additional screenshots (window paint blocked)

**Distinguished:** Verified browser/API/DB findings vs suspected (buyer advanced status escalation) marked in security doc.

---

## 13. Final quantitative summary

| Metric | Value |
|---|---|
| Next routes inventoried | **35** |
| Nest routes | **2** |
| Features WORKING (matrix) | **~9** |
| PARTIALLY_WORKING | **~16** |
| BROKEN | **~2** (hydration; org deep-link friction treated as broken UX) |
| MISSING | **~7** major capabilities |
| Critical security (P0) | **0 proven in local** |
| High security/architecture (P1) | Unauthenticated `/dev/email` (when flag on); Nest unreadiness; IDOR suite gap; AI pack noise + OpenAI pack mislabel; org-kind authz gap (P2) |
| Failed full E2E journeys | Buyer commercial loop; Platform admin; Payments |
| Top improvements | See backlog BL-001…BL-020 |

---

## 14. Recommended phases (await approval)

1. Stabilize UX/hydration/shells/security HTML leaks  
2. AI pack quality + honesty  
3. Authz tests + Nest readiness decision  
4. Close brokerage loop (shortlist→recs→agreement)  
5. Payments/admin/SEO only after above  

**Do not begin massive redesign until this audit package is reviewed.**

---

## SOURCE: `QA_TEST_STRATEGY.md`

<a id="source-qa-test-strategy-md"></a>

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
| `omar@blinkera.local` | `BlinkeraPlatform1!` | Single platform owner (`Omar Fattouh`) — ops + finance + support + CEO via `/platform` |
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

---

## SOURCE: `SECURITY_AUDIT.md`

<a id="source-security-audit-md"></a>

# Blinkera Security Audit

**Audit date:** 2026-12-02  
**Scope:** Local application code + browser authz probes. No production systems. Secrets from `.env` were **not** printed.

## Permission matrix (from code)

Source: `packages/domain/src/authorization.ts` + `database/src/access.ts`

### Organization roles → permissions

| Permission | owner | admin | member |
|---|---|---|---|
| organization:read/update/delete | ✓ / ✓ / ✓(owner) | ✓ / ✓ / — | ✓ / — / — |
| member:invite/remove | ✓ | ✓ | — |
| request/project create/read/update | ✓ | ✓ | ✓ |
| provider:read/manage | ✓ | ✓ | read only |
| opportunity:respond | ✓ | ✓ | ✓ |
| negotiation:read/post | ✓ | ✓ | ✓ |
| agreement:read/manage | ✓ | ✓ | read only |

### Platform roles (platform org membership)

| Permission | owner/admin | member |
|---|---|---|
| project:review, opportunity:*, proposal:*, negotiation:moderate, agreement:record, commerce:* | Full set | Limited (review/read/evaluate/moderate/commerce:read) |

**Server enforcement:** marketplace repositories commonly call `authorizeOrganizationAction` / `authorizePlatformAction` (verified across `database/src/*.ts`). Hidden UI is not the only control — good baseline.

---

## Findings

### SEC-00 — Unauthenticated `/dev/email` outbox (token theft)
- **Severity:** P1
- **Type:** SECURITY
- **Evidence:** `frontend/src/app/[locale]/dev/email/page.tsx` gated only by `devEmailOutboxEnabled()` (`NODE_ENV !== 'production'` && `BLINKERA_DEV_EMAIL_OUTBOX === 'true'`); **no session check**. Confirmed by [Security and authz audit](9df3e9ef-3725-4507-9422-31bf31976989).
- **Expected:** Auth-gated (ops-only) or impossible to hit without local secrets
- **Actual:** Anyone who can reach the host can read verify/reset/invitation links → account takeover on shared non-prod hosts
- **Fix:** Require authenticated platform staff; 404 when flag off; never enable on shared staging

### SEC-01 — Local ops credentials rendered in UI (non-production)
- **Severity:** P2 (P1 if staging uses `NODE_ENV=development`)
- **Type:** SECURITY
- **Evidence:** `/en/ops` when buyer denied access showed email/password `ops@blinkera.local` / `BlinkeraOpsLocal1!` (`ops/page.tsx` gated by `NODE_ENV !== 'production'`)
- **Expected:** Staff bootstrap via secure docs/seed only
- **Actual:** Any visitor/session hitting ops denial in non-prod sees passwords
- **Fix:** Remove password from HTML; link to seed command only; never ship to shared staging without production NODE_ENV

### SEC-02 — Nest API auth/database not ready
- **Severity:** P1 (architecture risk)
- **Type:** SECURITY / ARCHITECTURE
- **Evidence:** `GET http://localhost:3001/health` → `auth: disabled`, `database: missing`
- **Risk:** Target topology says Nest owns authz; current marketplace BFF is Next→DB. Dual paths can diverge.
- **Fix:** Do not expose Nest publicly until session guard + DB wired; migrate with parity tests

### SEC-02b — Org kind not enforced in authorize helpers / most actions
- **Severity:** P2
- **Type:** SECURITY
- **Evidence:** `database/src/access.ts` `authorizeOrganizationAction` checks membership + permission only — **not** `organization.kind`. Layouts enforce customer/provider; actions mostly use `readActiveOrganization()` only ([Security and authz audit](9df3e9ef-3725-4507-9422-31bf31976989)).
- **Risk:** Dual-membership users can exercise the wrong capability set against the active org (authz-model bypass of UI intent)
- **Fix:** Enforce kind in `authorizeOrganizationAction` (or every mutating action)
### SEC-04 — Hydration error overlays degrade security UX
- **Severity:** P3
- **Type:** SECURITY-adjacent / UI
- **Evidence:** Dev overlays intercept clicks; can train users to ignore warnings
- **Fix:** Eliminate hydration mismatches (`SiteHeader`, `admin/page`, `projects/page`)

### SEC-05 — Softa / demo credentials in docs and seeds
- **Severity:** P3 (local-only expected)
- **Type:** SECURITY
- **Evidence:** README + seed scripts document local passwords
- **Fix:** Keep labeled local-only; rotate before any shared environment

### SEC-06 — Buyer advanced status controls
- **Severity:** P3 (suspected)
- **Type:** SECURITY / AUTHORIZATION
- **Evidence:** Project detail exposes “Mark approved / needs_clarification / cancelled” to buyer
- **Need:** Confirm server-side allowed transitions cannot escalate into ops-only states
- **Fix:** Audit `projects` transition guards; hide ops-only actions from buyer UI

### SEC-07 — Cross-tenant IDOR
- **Severity:** Not fully proven / partially mitigated
- **Type:** SECURITY
- **Evidence:** Repository pattern requires org membership + resource joins; buyer blocked from `/admin`
- **Gap:** Systematic IDOR suite across every ID param not completed this pass
- **Fix:** Add automated cross-tenant tests for project/opportunity/proposal/agreement IDs

### SEC-08 — Payments honesty
- **Severity:** P2 product/security integrity
- **Type:** DATA_INTEGRITY
- **Evidence:** Commerce UI states ledger ≠ payment; no Paymob
- **Status:** Good honesty currently; must preserve when integrating payments

### SEC-09 — No CSRF token beyond SameSite cookie model
- **Severity:** P3 / needs review
- **Type:** SECURITY
- **Evidence:** Server Actions + Better Auth cookies (typical Next pattern)
- **Fix:** Document cookie SameSite/secure settings; verify Better Auth defaults in deploy config

---

## Verified positive controls

1. Unauthenticated protected route redirects to login.
2. Buyer cannot open ops desk (platform membership required).
3. Provider opportunities require match rows (not open browse).
4. Money helpers are decimal-safe; no fake payment success observed.
5. AI outputs are Zod-validated in `@blinkera/ai` paths (code).

## Untested / blocked

- Production cookie flags over HTTPS
- Password reset token abuse
- Invitation takeover
- Rate limiting / lockout
- Full IDOR matrix
- Dependency CVE triage beyond CI `pnpm audit` presence

---

## SOURCE: `UI_UX_AUDIT.md`

<a id="source-ui-ux-audit-md"></a>

# Blinkera UI/UX Audit

**Audit date:** 2026-12-02  
**Method:** Live browser snapshots on localhost + one saved homepage screenshot.  
**Screenshot store:** `screenshots/` (see `screenshots/README.md` for capture limitations).

## Overall visual assessment

Blinkera’s marketing homepage feels comparatively polished (full-bleed industrial hero, clear brand, intentional typography via Syne/DM Sans/Noto Arabic). Authenticated workspaces feel functional but denser, with inconsistent shell chrome and frequent **dev hydration issue overlays** that block interaction.

Product fit for B2B brokerage: promising on public site; workspace UX still “ops console / MVP denseness” rather than enterprise calm.

---

## Cross-cutting issues

### UX-01 Dual navigation models (P2)
- **Problem:** Marketing/Auth use `SiteHeader` + Menu; workspaces use `DashboardShell` sidebar + topbar; some pages still `AuthShell`. Users previously reported disappearing/confusing headers.
- **Evidence:** Softa screenshot history (AuthShell opportunities); current DashboardShell opportunities; `/ops` and `/admin/proposals/[id]` still AuthShell.
- **Impact:** Users lose orientation between roles and pages.
- **Fix:** Finish shell unification; one persistent role chrome.

### UX-02 Desktop nav collapses to “Menu” (P2)
- **Problem:** Even on desktop snapshots, primary nav is behind a Menu control (`DashboardNav` mobile pattern). Sidebar may be CSS-hidden depending on viewport CSS.
- **Evidence:** `/admin`, `/projects`, `/opportunities` snapshots show Menu button, not always visible nested sidebar groups.
- **Impact:** Nested “marketplace / decisions” IA is hard to discover.
- **Fix:** Always-visible desktop sidebar; Menu only &lt;768px.

### UX-03 React hydration errors (P1 UX / P2 quality)
- **Problem:** Next.js “1 Issue” hydration overlays on `SiteHeader`, `admin/page.tsx`, `projects/page.tsx`.
- **Evidence:** Browser issue overlay text citing those files; clicks intercepted.
- **Impact:** Trust, accessibility, and automation broken; looks unstable.
- **Fix:** Remove SSR/client divergent rendering (dates, `window` branches, locale formatting).

### UX-04 Ops desk density (P2)
- **Problem:** Long unpaged lists of published opportunities/proposals; hard to scan by project pack on desk home.
- **Evidence:** `/admin` and `/admin/proposals` huge snapshots.
- **Impact:** Ops cannot prioritize next action beyond the banner.
- **Fix:** Filters, pack grouping on desk, pagination, stronger “Do this next”.

### UX-05 Active organization friction (P2)
- **Problem:** Provider with existing membership redirected to “Create your company” when no active org cookie.
- **Evidence:** `provider1` → `/opportunities` → `/organizations/new?kind=provider`.
- **Impact:** Looks like data loss; blocks matching inbox.
- **Fix:** Auto-select sole membership; clearer “select workspace” interstitial.

### UX-06 Empty / guidance states (P3 improving)
- **Problem historically:** Softa empty opportunities without list guidance.
- **Current:** Opportunities page has metrics + list-needed banner copy (verified in code + provider1 listed state).
- **Fix:** Keep; add Softa-specific verification in demo script.

### UX-07 AI honesty copy drift (P2)
- **Problem:** Home claims deterministic-only analyzer while NLP is live.
- **Evidence:** `/en` and `/ar` copy vs NLP health/analyze success.
- **Impact:** Trust/compliance with product rules.
- **Fix:** Dynamic honesty based on configured provider.

### UX-08 Commerce honesty (positive)
- Ledger screens clearly state no escrow/payment success — preserve this pattern.

### UX-09 Arabic RTL (positive / partial)
- `/ar` sets `dir=rtl`, Arabic title, localized CTAs — verified.
- Full RTL visual pass of dashboards not completed (screenshot window blocked).

---

## Page notes

| Page | Quality | Notes |
|---|---|---|
| Home EN | Strong | Brand-first hero; screenshot `screenshots/public/home-en-desktop.png` |
| Home AR | Strong structure | Localized; RTL |
| Login | Good | Clear form; hydration overlay |
| Account hub | Good | Role isolation messaging clear |
| Buyer projects | Fair | Metrics helpful; hydration; Menu nav |
| Buyer project detail | Fair–Good | Pack + analysis hierarchy readable; advanced status clutter |
| Ops desk | Fair | Useful next-action banner; list overload; hydration |
| Ops commerce | Good | Metrics + honesty |
| Provider opportunities | Good | Metrics + matched list when listed |
| Ops proposal detail | Fair | Feature-rich but AuthShell inconsistency |

## Responsive

| Viewport | Result |
|---|---|
| Desktop ~1440 | Homepage OK; workspaces Menu-centric |
| Mobile 390×844 (emulated) | Emulation applied; commerce still usable; full matrix incomplete |
| Tablet | Not fully captured |
| Screenshot failures | Cursor browser window hidden blocked additional PNGs |

## Accessibility (limited)

- Many inputs have accessible names in snapshots (good).
- Hydration overlays harm focus/click.
- No axe-core run this pass → **do not claim WCAG compliance**.
- Heading hierarchy generally present (h1 page titles).

## Redesign vs refine

| Needs redesign | Needs refine only |
|---|---|
| Ops desk information architecture | Home hero polish |
| Global authenticated navigation IA | Commerce honesty panels |
| Proposal evaluation workspace density | Provider opportunities empty/list states |
| Platform admin (missing) | Login/register basics |

---

## SOURCE: `USER_JOURNEY_RESULTS.md`

<a id="source-user-journey-results-md"></a>

# User Journey Results

**Audit date:** 2026-12-02  
**Environment:** Local Next (`:3000`), Nest (`:3001`), NLP (`:8100`), Postgres via app `.env`  
**Accounts used:** `ops@blinkera.local`, `buyer1@demo.blinkera.local`, `provider1@demo.blinkera.local`  
**Not used:** Softa personal email login (password unknown); Softa matching verified via DB only

Verdict per journey: **PASS** | **PARTIAL** | **FAIL** | **BLOCKED**

---

## Buyer journey — PARTIAL

| Step | Result | Evidence |
|---|---|---|
| 1 Registration | NOT_RETESTED | Seeded demo buyer used |
| 2 Login | PASS | Browser login → `/account` as Demo Buyer 1 |
| 3 Profile completion | N/A | No separate buyer profile entity beyond org |
| 4 Organization setup | PASS | Demo Buyer Co 1 listed; Enter buyer workspace |
| 5 Project creation | PARTIAL | Create page exists; not freshly created this pass |
| 6 Project submission / send to ops | PARTIAL | “Send to Blinkera ops” + status controls visible on project detail |
| 7 AI analysis | PASS (labeled) | Analysis shown as `deterministic_dev` with facts + review items |
| 8 Clarification questions | NOT_TESTED | Route exists; no open clarifications for buyer1 |
| 9 Requirement review | PASS | Multi-need pack with Accept/Reject |
| 10 Project tracking | PASS | List metrics + detail status `awaiting_review` |
| 11 Published opportunities | N/A (buyer) | Buyer does not browse marketplace by design |
| 12–14 Proposal view/compare/select | FAIL for this account | Recommendations metric `0`; no shortlist visible |
| 15 Transaction tracking | FAIL / MISSING | No payment transactions |
| 16 Notifications | NOT_TESTED | Page exists |

**Break points:** commercial loop incomplete for buyer1 (no shortlisted offers); payments missing; clarification/notification not exercised.

---

## Provider journey — PARTIAL

| Step | Result | Evidence |
|---|---|---|
| 1–2 Register/login | PASS (seeded) | `provider1@demo.blinkera.local` |
| 3–4 Profile/company | PARTIAL | Membership exists; must Enter workspace from hub; deep-link `/opportunities` without active org redirected to create company |
| 5–6 Categories/capabilities | PASS (seeded) | Listed; Software Development · UI/UX Design |
| 7 Opportunity discovery | PASS | `/opportunities` showed **21 matched posts** |
| 8 Opportunity details | PARTIAL | List CTAs present; detail page code verified earlier; not deep-opened this pass |
| 9–12 Proposals | PARTIAL | Pages/shells exist; fresh draft not submitted this pass; ops inbox has many seed proposals |
| 13 Notifications | NOT_TESTED | |
| 14 Transactions | MISSING | |

**Softa (real org):** listed with categories technology/software-development/legal-services; **24** published matches in DB — empty inbox was a prior matching/list timing issue, now mitigated.

**Break points:** active-organization friction; proposal E2E not fully browser-walked; payments missing.

---

## Operations journey — PARTIAL

| Step | Result | Evidence |
|---|---|---|
| 1 Login | PASS | Ops credentials |
| 2 Dashboard | PASS | `/admin` desk with metrics + published queue |
| 3–4 New project notification / review | PARTIAL | Ready-to-prepare metric `0`; desk shows published work |
| 5 AI analysis review | PARTIAL | Via project/ops flows; desk itself shows posts not raw analysis |
| 6–8 Requirement edit / info request / approval | PARTIAL | Code exists (requirements ops); not fully clicked |
| 9–11 Opportunity create/publish/match | PASS (seeded state) | Published posts + provider matches observed |
| 12 Proposal inbox | PASS | `/admin/proposals` large inbox |
| 13–15 AI eval / shortlist / buyer recs | PARTIAL | Ranking code/tests; buyer1 still 0 recs |
| 16 Transactions | MISSING | Ledger only |
| 17 Commission management | PASS | `/admin/commerce` policies + create form |

**Break points:** hydration error on desk; AuthShell leftover on proposal detail; no payment; incomplete shortlist→buyer loop for audited buyer.

---

## Platform admin journey — FAIL / MOSTLY MISSING

| Step | Result |
|---|---|
| User management | MISSING |
| Organization management UI | MISSING (DB/seed only) |
| Role/permission management UI | MISSING (domain matrix code-only) |
| Category management UI | MISSING (seed/sync) |
| Commission policy management | PASS (ops commerce) |
| AI configuration UI | MISSING (env-driven) |
| Platform settings | MISSING |
| Audit logs | MISSING |

Ops desk ≠ full platform admin console.

---

## Cross-cutting authz checks

| Check | Result |
|---|---|
| Unauthenticated `/projects` | Redirects to login (`307` → `/en/login?next=%2Fprojects`) |
| Buyer → `/admin` | Redirected to `/ops?error=flash.opsNotLinked` with denial message |
| Provider matches isolated | Provider1 sees software/UI matches only |
| Nest API readiness | Health OK but `database: missing`, `auth: disabled` — not production API boundary |

---

## End-to-end verdict

No single role completed a full commercial loop (project → publish → propose → shortlist → agree → ledger → pay) in this audit session without relying on pre-seeded intermediate state. Core slices work; **E2E brokerage award path is incomplete**.

---

## SOURCE: `.github/prompts/continue-project.prompt.md`

<a id="source-github-prompts-continue-project-prompt-md"></a>

---
name: Continue Blinkera Project
description: "Inspect progress, verify the previous phase, and implement the next incomplete Blinkera phase."
argument-hint: "Optional constraint or priority for this implementation cycle"
agent: agent
---

# Continue Blinkera Engineering Loop

Continue Blinkera using the [master engineering directive](../../docs/prompts/blinkera-master-engineering-directive.md), [AGENTS.md](../../AGENTS.md), and architecture decisions in [DECISIONS.md](../../docs/architecture/DECISIONS.md).

First inspect implementation and progress:

- [PROJECT_STATUS.md](../../docs/progress/PROJECT_STATUS.md)
- [NEXT_TASKS.md](../../docs/progress/NEXT_TASKS.md)
- [IMPLEMENTATION_LOG.md](../../docs/progress/IMPLEMENTATION_LOG.md)
- [REQUIREMENTS_CHECKLIST.md](../../docs/progress/REQUIREMENTS_CHECKLIST.md)

Verify the previous phase acceptance criteria and fix outstanding issues before moving forward.

Then implement the next incomplete phase as a complete vertical slice. Prefer NestJS API ownership for new business-critical logic (ADR 0004). Keep Drizzle (ADR 0005) and Better Auth (ADR 0007). Do not duplicate existing verified behavior.

Run lint, typecheck, relevant tests, and builds for affected apps. Update PROJECT_STATUS, NEXT_TASKS, IMPLEMENTATION_LOG, and the requirements checklist with actual results.

Never claim a feature, integration, or phase complete unless implemented and verified. If an external service is unavailable, document the blocker and leave an explicit integration boundary.

## Cycle request

Continue with the next implementation phase.

First inspect the current implementation and progress documentation.

Verify that all previous phase acceptance criteria pass.
Fix any outstanding issues before proceeding.

Implement the next phase as complete vertical slices.
Run the relevant quality gates and update documentation.

Do not duplicate existing work.
Do not skip tests.
Do not claim unverified completion.

${input:priority:Optional priority or constraint for this cycle}

---

## SOURCE: `ai/python/README.md`

<a id="source-ai-python-readme-md"></a>

# Blinkera Python NLP Analysis

Real ML/NLP analysis service for buyer project briefs.

## What it does

1. **Category classification** — TF-IDF + Logistic Regression trained on Blinkera category corpus
2. **Entity extraction** — quantity, location, materials, quality signals via NLP/regex
3. **Gap detection** — missing fields providers need before quoting
4. **Provider-matching guidance** — recommended opportunity category for ops publish

Architecture rule: this service analyzes only. Persistence stays in `database/` via the TypeScript analysis workflow.

## Local setup

```bash
cd ai/python
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
# source .venv/bin/activate

pip install -r requirements.txt
python scripts/train_model.py
uvicorn app.main:app --reload --port 8100
```

Health check: `GET http://127.0.0.1:8100/health`

## Wire into Blinkera

In root `.env` / `frontend/.env` (server-side only; never `NEXT_PUBLIC_`):

```env
# Local NLP
BLINKERA_AI_PROVIDER=python_nlp
BLINKERA_NLP_URL=http://127.0.0.1:8100

# Or Gemini (official @google/genai)
# BLINKERA_AI_PROVIDER=gemini
# GEMINI_API_KEY=
# GEMINI_MODEL=gemini-3.8-flash
```

Then submit a project for analysis from the buyer workspace. Health: `pnpm ai:health`. Gemini smoke: `pnpm ai:smoke:gemini`.

## Tests

```bash
pytest
```

## Docker

```bash
docker compose up nlp
```

---

## SOURCE: `docs/architecture/adr/0002-authentication-and-tenancy.md`

<a id="source-docs-architecture-adr-0002-authentication-and-tenancy-md"></a>

# ADR 0002 — Authentication and organization tenancy

## Status

Accepted for the current implementation slice.

## Decision

Blinkera uses Better Auth with the PostgreSQL Drizzle adapter for users, sessions, credential accounts, email verification, password reset, organizations, members, and invitations.

Marketplace permissions are mapped in `@blinkera/domain` from the stored organization role. Server code loads the membership for the session user and the session's active organization before it reads or writes organization drafts. The draft API does not accept a user id or organization id from the client.

Email delivery is an explicit mode. `outbox` stores verification, reset, and invitation links in PostgreSQL for local development and is rejected in production. `unconfigured` fails the account action instead of pretending a message was sent. No SMTP provider is included in this slice.

Anonymous browser drafts remain for visitors who are not signed in. A verified session without an active organization does not fall back to that browser draft.

Organization deletion is disabled until a reviewed deletion workflow exists.

## Consequences

- Account pages and the draft API require the auth environment variables before they can use a session.
- The development outbox contains secrets. It is limited to non-production and an explicit flag.
- Better Auth's rate limit is per process. A shared deployment still needs a distributed limit.
- Tenant isolation is application-enforced. PostgreSQL row-level security is not enabled.
- The visual system stays the existing monochrome CSS so account screens match the intake flow. Tailwind and shadcn remain a later design-system migration rather than a second style system in this slice.

---

## SOURCE: `docs/architecture/adr/0003-projects-and-provider-profiles.md`

<a id="source-docs-architecture-adr-0003-projects-and-provider-profiles-md"></a>

# ADR 0003: Organization projects and provider profiles

## Status

Accepted for the current slice.

## Context

Authenticated request drafts already belong to the active organization. Customers need a private place to group that work, and organizations need a way to describe services without implying that Blinkera has verified them or matched them to a request.

## Decision

- A project belongs to one organization. Members can create, read, and update projects. Status moves from `draft` to `active`, then to `completed` or `cancelled`. `completed` and `cancelled` are terminal. Projects are not published to providers.
- A request draft can be attached only when it is an unpublished draft owned by the same organization. The check runs in the same transaction as the update.
- A provider profile belongs to one organization. Owners and admins can save it and change it between `draft` and `listed`. Members can read it. The directory returns listed profiles only, and only the organization name, slug, summary, service area, categories, and capabilities.
- Listing means a signed-in, verified user can see the profile. It is not verification, matching, or an offer.

## Consequences

Offers, request publication, provider selection, and AI-assisted matching remain separate work. The directory is unavailable until account configuration and the database are present; the pages say so instead of showing sample providers.

---

## SOURCE: `docs/architecture/adr/0004-application-topology.md`

<a id="source-docs-architecture-adr-0004-application-topology-md"></a>

# ADR 0004 — Application topology (Next.js + NestJS + worker)

## Status

Accepted (2026-11-30)

## Context

The new master directive requires independently deployable Next.js web, NestJS API, and worker applications. The repository currently runs a modular monolith: Next.js App Router owns UI, server actions, and REST route handlers; BullMQ lives in `packages/worker`.

## Decision

Adopt the directive’s three-runtime topology as the **target**:

1. `apps/web` — Next.js App Router for public site, customer/provider dashboards, and admin UI. Prefer Server Components. Call NestJS for business-critical mutations as domains migrate.
2. `apps/api` — NestJS REST API owning marketplace, commercial, authorization, and financial rules. OpenAPI published from NestJS.
3. `apps/worker` (NestJS or Nest-compatible process) — BullMQ processors for AI, matching, notifications, expirations, reconciliation. The existing `packages/worker` category sync moves under this app during Phase 2.

Until a domain module is migrated, Next.js may keep the current verified handlers. Migration is domain-by-domain, with contracts in `@blinkera/contracts` shared by both runtimes.

## Consequences

- Phase 2 must scaffold NestJS without breaking the verified web build.
- Critical commission, proposal selection, and authorization logic must not remain only in React.
- Duplicate business rules across Next and Nest are forbidden; extract to `packages/domain` or Nest domain services.

---

## SOURCE: `docs/architecture/adr/0005-persistence-orm.md`

<a id="source-docs-architecture-adr-0005-persistence-orm-md"></a>

# ADR 0005 — Persistence ORM (Drizzle retained)

## Status

Accepted (2026-11-30)

## Context

The directive names Prisma. The repository already has Drizzle schema, three versioned SQL migrations, Better Auth’s Drizzle adapter, and PGlite integration tests that apply those migrations.

## Decision

**Retain Drizzle ORM** as Blinkera’s PostgreSQL access layer for NestJS and Next.js.

Prisma is deferred. A future Prisma adoption would require a formal migration plan, Better Auth adapter replacement or dual-write period, and re-verification of all integration tests—none of which is justified while Drizzle already satisfies relational modeling, migrations, transactions, and indexes.

NestJS modules import `@blinkera/database` (or thin repositories wrapping it). New entities continue as Drizzle tables with generated SQL migrations.

## Consequences

- Documentation that says “Prisma” in the directive maps to “PostgreSQL via Drizzle” in this repository.
- ERD and domain docs describe relational tables, not Prisma models.
- Revisit only if NestJS tooling or hiring constraints make Prisma mandatory.

---

## SOURCE: `docs/architecture/adr/0006-design-system.md`

<a id="source-docs-architecture-adr-0006-design-system-md"></a>

# ADR 0006 — Design system (Tailwind + shadcn migration)

## Status

Accepted (2026-11-30)

## Context

The directive requires Tailwind CSS, shadcn/ui, Radix, and Lucide. Existing screens use intentional monochrome CSS (ADR 0002 deferred Tailwind to avoid two style systems mid-auth).

## Decision

1. Introduce Tailwind CSS + shadcn/ui + Radix + Lucide in `packages/ui` and new surfaces.
2. Migrate existing monochrome pages incrementally; do not restyle every screen in one PR.
3. Keep black/white/charcoal enterprise visual language; avoid decorative AI-dashboard aesthetics.
4. English-first with RTL/Arabic readiness in the design tokens and layout primitives.

## Consequences

- New NestJS-backed UI work uses the shared UI package.
- Visual inconsistency is temporary and tracked; each migrated page must remain accessible (WCAG 2.2 AA target).

---

## SOURCE: `docs/architecture/adr/0007-identity-and-rbac-expansion.md`

<a id="source-docs-architecture-adr-0007-identity-and-rbac-expansion-md"></a>

# ADR 0007 — Identity and RBAC expansion

## Status

Accepted (2026-11-30)

## Context

Better Auth already provides users, sessions, organizations, members (`owner`/`admin`/`member`), and invitations. The directive requires customer, provider, and internal Blinkera role families with resource-level authorization.

## Decision

1. **Keep Better Auth** as the identity and session system for web and API.
2. NestJS authenticates by validating the Better Auth session (shared `@blinkera/auth` helpers / cookie inspection). Do not invent a second password store.
3. Add `organization.kind`: `customer` | `provider` | `platform` (platform orgs are Blinkera internal).
4. Expand membership roles per kind (see RBAC matrix). Map today’s `owner`/`admin`/`member` onto customer and provider orgs as the baseline; introduce specialized roles without breaking existing memberships.
5. Platform employees use `platform` organization membership or an explicit `platform_role` assignment—never a client-supplied role claim.
6. All authorization checks run on the server (NestJS guards / domain policy). Frontend role labels are display-only.

## Consequences

- Email verification and org invitation flows remain.
- Org deletion stays disabled until a reviewed workflow exists.
- Real SMTP remains a deployment blocker; outbox stays local-only.

---

## SOURCE: `docs/architecture/adr/0008-project-opportunity-separation.md`

<a id="source-docs-architecture-adr-0008-project-opportunity-separation-md"></a>

# ADR 0008 — Project, requirement, and opportunity separation

## Status

Accepted (2026-11-30)

## Context

Current `projects` are private workspace containers with statuses `draft`/`active`/`completed`/`cancelled`. `request_drafts` are unpublished intake records. The directive’s project status machine includes marketplace publication, proposals, awards, and execution.

## Decision

Treat these as **separate aggregates**:

| Aggregate | Meaning |
|---|---|
| **Project** | Customer-owned workspace for a business need. Drafting, attachments, clarifications, and AI analysis live here. |
| **Requirement** | Structured, customer-approved facts about the project (evolves from today’s request drafts). |
| **Opportunity** | Internal/marketplace artifact created after analysis and admin approval. Sanitized provider-facing brief. |
| **Proposal** | Provider commercial offer against an opportunity. |
| **Agreement / Transaction** | Post-acceptance commercial records. |

Current project statuses remain valid for the **workspace** until the richer lifecycle is modeled. Marketplace states (`SUBMITTED`, `PUBLISHED`, `RECEIVING_PROPOSALS`, …) attach to project workflow **and/or** opportunity workflow explicitly—never by silently overloading today’s four statuses.

No opportunity is published without authorized approval. AI never auto-publishes or auto-awards.

## Consequences

- Do not rename existing project rows into opportunities.
- Publication and offers are a later vertical slice with new tables and state machines.
- Provider directory listing remains unrelated to opportunity distribution.

---

## SOURCE: `docs/architecture/adr/0009-multi-requirement-opportunities.md`

<a id="source-docs-architecture-adr-0009-multi-requirement-opportunities-md"></a>

# ADR 0009 — Multi-requirement opportunities

## Status

Accepted (2026-12-01)

## Context

Blinkera must support one Business Project that needs many provider categories (e.g. software + UI/UX + marketing + legal). The previous unique constraint `opportunities_project_unique` forced a single opportunity per project and collapsed the product into a one-category marketplace.

## Decision

1. Persist `project_requirements` rows linked to a project (and optionally an analysis).
2. Allow many opportunities per project.
3. Link an opportunity to at most one requirement (`opportunities.requirement_id` unique when set).
4. AI may **suggest** requirements; Operations prepares/publishes opportunities; AI never auto-publishes.

## Consequences

- Matching and proposal evaluation stay per opportunity/category.
- Legacy projects without requirements can still prepare a single opportunity via the legacy path.
- Ops UI must surface requirements as first-class review units.

---

## SOURCE: `docs/architecture/adr/0010-nest-api-readiness.md`

<a id="source-docs-architecture-adr-0010-nest-api-readiness-md"></a>

# ADR 0010 — Nest API readiness while marketplace still uses Next BFF

## Status

Accepted — 2026-12-02

## Context

SYSTEM_DESIGN targets Next.js web + NestJS API + worker. Today the working marketplace still runs through Next server actions into `@blinkera/database`. Nest exposes `/health` and authenticated `/v1/me` only. Audit BL-008 flagged Nest health reporting `auth:disabled` / `database:missing` in local runs without API env.

## Decision

1. **Keep Nest private for marketplace domains** until a domain is deliberately migrated off the Next BFF. Do not pretend Nest owns projects/opportunities yet.
2. **`/health` must be honest:** report env configuration plus a live DB ping when `DATABASE_URL` is present (`ok` / `unreachable`), and report auth as `ready` only when Better Auth env is configured (session guard + `/v1/me` are wired).
3. Missing env remains a valid local state (`missing` / `disabled`) — not a fake green.

## Consequences

- Local Nest without `.env` still shows missing/disabled — correct.
- With the same auth/DB env as web, Nest health can show `auth:ready` and `database:ok`.
- Marketplace IDOR coverage stays on database helpers (BL-009) until Nest owns those routes.

## Update — 2026-12-02 (CIP-5 / BL-030)

- First marketplace read domain migrated: `GET /v1/projects` (session + active org + `project:read` via `listProjects`).
- Health reports `marketplaceApi: { status: 'partial', migrated: ['projects'], remaining: 'next_bff' }`.
- Web `/projects` prefers Nest via `BLINKERA_API_BASE_URL` (default local `:3001`) and falls back to the interim BFF when Nest is unreachable.
- `database` → `@blinkera/ai` inversion remains open for a follow-up slice (analysis still called from database repositories).

---

## SOURCE: `docs/architecture/adr/0011-provider-ecosystem-2.md`

<a id="source-docs-architecture-adr-0011-provider-ecosystem-2-md"></a>

# ADR 0011 — Provider Ecosystem 2.0 foundations

## Status

Accepted — 2026-12-02

## Context

The existing provider profile (`summary`, `service_area`, flat category checkboxes, free-text capabilities, draft/listed) is insufficient for factories, workshops, suppliers, logistics, software firms, and professional services. The product needs managed provider types, verification levels distinct from directory listing, hierarchical taxonomy, and progressive onboarding — without breaking category-based opportunity matching.

## Decision

1. **Preserve** `draft`/`listed` listing, exact leaf-category matching, and `syncPublishedMatchesForProvider`.
2. **Add** managed `provider_types` table (seeded catalog, extensible in DB).
3. **Add** profile identity/verification fields; listing ≠ verification (ADR 0003 unchanged).
4. **Add** taxonomy parent groups via `categories.parent_slug`; matching remains on leaf slugs only.
5. **Ship progressively**: portfolio / work-history stubs, verification document submit+ops review, deterministic AI opportunity recommendations, and proposal assistant checklists may land before CEO center and synthetic 10k datasets (`BLINKERA_MASTER_EXECUTION.md`).
6. **Refuse** destructive production resets for synthetic data; isolated seed commands only.
7. **Keep honesty labels**: deterministic adapters must not claim generative AI, win probability, or fabricated ratings.

## Consequences

- Provider UI collects business type and identity while keeping the category form for matching.
- Completeness is a field checklist, not a reputation score.
- Ops can accept/reject verification documents (`provider:verify`) without auto-listing the provider.
- CEO Intelligence Center and large synthetic marketplaces remain later phases.

---

## SOURCE: `docs/architecture/adr/0012-ai-intelligence-engine-2.md`

<a id="source-docs-architecture-adr-0012-ai-intelligence-engine-2-md"></a>

# ADR 0012 — AI Intelligence Engine 2.0 foundations

## Status

Accepted — 2026-12-02

## Context

Blinkera’s only live AI/ML path today is **project analysis** (`deterministic_dev` | optional OpenAI | optional Python NLP). Provider matching, proposal scoring/ranking, provider “AI” recommendations, proposal assistant, and CEO metrics are deterministic or SQL — correctly labeled, but insufficient for guided Business Discovery → Blueprint → requirement intelligence.

`SYSTEM_DESIGN.md` requires AI to stay advisory, versioned, usage-tracked, and unable to mutate commercial state without humans.

## Decision

1. **Keep** `@blinkera/ai` as the AI boundary. Extend it with orchestrator entry points; do not scatter prompts in the frontend.
2. **Preserve** labeled deterministic cores as baselines/fallbacks for discovery, blueprint, analysis, scoring, and matching eligibility.
3. **First vertical slice:** idea → guided discovery turn → structured answers → Business Blueprint (facts vs assumptions) → requirement suggestions → buyer review → existing ops analysis path.
4. **Defer** generative CEO forecasting / invented GMV. Embeddings hybrid matching, research agent, multimodal extract, and golden eval platform shipped in later slices (AI-6…AI-10); keep honesty labels.
5. **Refuse** fabricating providers, prices, market statistics, or auto-publishing opportunities.
6. AI package **must not** write commercial decisions; database/backend persist after permission checks.

## Consequences

- New domain modules for discovery stages and blueprint schemas.
- Versioned prompt registry inside `ai/`.
- Optional persistence tables for discovery sessions and blueprint versions.
- Existing `/start` guided profile remains; intelligence slice adds server-backed discovery/blueprint without pretending localStorage is AI.

---

## SOURCE: `docs/architecture/adr/0013-cfm-communication-finance.md`

<a id="source-docs-architecture-adr-0013-cfm-communication-finance-md"></a>

# ADR 0013 — Communication, Financial & Transaction Management (CFM)

**Status:** Accepted  
**Date:** 2026-12-02  
**Related:** [SYSTEM_DESIGN.md](../../../SYSTEM_DESIGN.md), [BLINKERA_MASTER_EXECUTION.md](../../../BLINKERA_MASTER_EXECUTION.md)

## Context

Blinkera had proposal-scoped negotiation threads, in-app notifications, flat commission policies, and an append-leaning ledger on agreement record — but no unified conversations, support tickets, chat unlock policy, progressive commissions, commerce transactions/milestones, payment adapter, or payouts.

## Decision

1. **Topology:** CFM ships on the interim Next.js BFF → `@blinkera/database` → `@blinkera/domain` path. Nest remains smoke-only until slices migrate.
2. **Conversations:** New polymorphic `conversations` / `messages` model. Preserve `negotiation_*` tables; bridge via `source_negotiation_thread_id`.
3. **Support:** Tickets own a `SUPPORT_TICKET` conversation; immutable status events; configurable categories.
4. **Chat unlock:** Domain policy + persisted unlock decision; every message write/read goes through server-side access checks.
5. **Commission:** Extend domain calculator with progressive marginal tiers; immutable calculation snapshots; overrides are new audited records.
6. **Payments:** `PaymentProviderPort` with sandbox adapter only. Paymob stub stays `not_configured`. No escrow claims. No success without verified sandbox/provider confirmation.
7. **Staff roles:** Platform membership roles add `support` and `finance` beside Ops (`owner`/`admin`) and CEO (`member`).

## Consequences

- Migrations start at `0026_*`.
- CEO/Finance metrics must separate GMV, earned commission, and collected cash.
- Attachment downloads inherit conversation ACL.

---

## SOURCE: `e2e/README.md`

<a id="source-e2e-readme-md"></a>

# Blinkera Playwright smokes (MPP-13 / BL-012)

## Run

1. Start the web app (`pnpm --filter @blinkera/web dev` or production start).
2. Install browsers once: `pnpm exec playwright install chromium`
3. Public smokes:

```bash
pnpm exec playwright test
```

## Auth-gated discovery smoke

Set seeded buyer credentials (demo marketplace seed uses `buyer1@demo.blinkera.local` / `DemoBuyerLocal1!`):

```bash
$env:BLINKERA_E2E_BUYER_EMAIL='buyer1@demo.blinkera.local'
$env:BLINKERA_E2E_BUYER_PASSWORD='DemoBuyerLocal1!'
pnpm exec playwright test e2e/smoke/discovery-approve.spec.ts
```

Optional base URL override: `BLINKERA_E2E_BASE_URL=http://127.0.0.1:3000`

## Honesty

These smokes verify route reachability and basic buyer discovery entry. They do not claim production AI quality or payment success.

---

## SOURCE: `frontend/AGENTS.md`

<a id="source-frontend-agents-md"></a>

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

## SOURCE: `screenshots/README.md`

<a id="source-screenshots-readme-md"></a>

﻿# Screenshots

Captured during QA audit on 2026-12-02 against local `http://localhost:3000`.

## Available

- `public/home-en-desktop.png` — English marketing homepage hero (desktop capture).
- `ai-nlp-scenarios.json` — raw NLP `/v1/analyze/project` responses summary for 10 scenarios.

## Limitations

- Additional page screenshots were blocked when the Cursor browser window was hidden (`browser_take_screenshot` cannot paint).
- Visual inspection still performed via live accessibility snapshots for ops desk, commerce, buyer projects/detail, provider opportunities, Arabic homepage, login, and authz redirects.
- No fabricated screenshot references are used in audit docs.

---

---

## Business Discovery Transformation (2026-12-05)

<a id="business-discovery-transformation"></a>

Single source of truth for the conversation-first discovery journey. Status values: `NOT_STARTED` | `IN_PROGRESS` | `BLOCKED` | `IMPLEMENTED` | `TESTED` | `VERIFIED`.

### Inventory (reuse)

| Area | Location | Status |
|------|----------|--------|
| Conversational discovery domain + Live Brief 2.0 + Stage-Aware Readiness & Dynamic Criteria (`upsertDynamicCriteria`, `consultantState`, `intentionalCorrection`) | `shared/domain/src/conversational-discovery.ts` | VERIFIED |
| Business Insights Engine (10 categories), Question Context ("Why does this matter?"), & Prompt-Injection Defense | `shared/domain/src/discovery-intelligence.ts` | VERIFIED |
| Next-Gen AI Business Consultant (`business-discovery.chat.v3`) + Gemini failover & 3m health cooldown | `ai/src/conversational-discovery.ts`, `ai/src/prompt-registry.ts`, `ai/src/providers/gemini.ts` | VERIFIED |
| Chat message persistence, `brief_json`, `project_id`, safe draft deletion, optimistic concurrency lock (`expectedUpdatedAt`) & latest-message editing (`0039_conversational_discovery`) | `database/src/ai-discovery.ts`, `database/drizzle/0039_conversational_discovery.sql` | VERIFIED |
| Full-bleed Seamless Chat-First `/discover` (`DiscoveryChatHome`: in-place chat via `POST /api/discover/start`, History Drawer, Attachments, Live Brief & Dynamic Criteria Drawer) + Hybrid Workspace | `frontend/src/components/discovery/DiscoveryChatHome.tsx`, `frontend/src/app/api/discover/start/route.ts`, `frontend/src/components/discovery/ConversationalDiscoveryWorkspace.tsx`, `frontend/src/app/api/discover/[sessionId]/*` | VERIFIED |
| Discovery domain + question bank | `shared/domain/src/business-discovery.ts` | VERIFIED |
| Blueprint schema + deps graph (JSON) | `shared/domain/src/business-blueprint.ts` | VERIFIED |
| Discovery turns AI | `ai/src/discovery.ts` | VERIFIED (adaptive + provenance + honesty) |
| Blueprint generate AI | `ai/src/blueprint.ts` | IMPLEMENTED |
| Session/blueprint persistence | `database/src/ai-discovery.ts`, `blueprint-project.ts` | VERIFIED |
| Requirement dependency edges | `project_requirement_dependencies` + readiness helper | IMPLEMENTED |
| Web actions + `/discover*` | `frontend/src/lib/server/discovery-actions.ts` | VERIFIED |
| Ops prepare/publish per need | `/admin` + opportunities | VERIFIED |
| Legacy `/start` localStorage wizard | `BusinessDiscoveryGuide` | DEPRECATED target |

### Current E2E workflow

idea ? guided Q&A turns ? blueprint versions ? buyer approve ? `createProjectFromBlueprintSession` ? analysis/requirements ? ops prepare/publish ? category matches ? proposals.

### Problems addressed by this transformation

1. Entry UX form-first, not consultant conversation.
2. Turns bank-driven; limited adaptive free-form intelligence.
3. Provenance under-surfaced in blueprint UX.
4. Requirement dependencies not persisted on `project_requirements`.
5. Dual discovery UX (`/discover` vs `/start`).
6. Research/memory not fed into discovery turns.

### Tracker

| Phase | Work | Status |
|-------|------|--------|
| 0 | This documentation section | IMPLEMENTED |
| 1 | Conversation-first `/discover` entry + chat-like session UI | VERIFIED |
| 2 | Structured adaptive turns + provenance + memory context | VERIFIED |
| 3 | Sectioned blueprint UX + overview edit/confirm | VERIFIED |
| 4 | `project_requirement_dependencies` + readiness helper | VERIFIED |
| 5 | Ops discovery context + soft publish readiness warnings | VERIFIED |
| 6 | Tests + EN/AR browser verification | VERIFIED |

### Acceptance (target)

Beginner can start from one NL idea; adaptive Q&A; blueprint review/approve; independent requirements; deps/readiness; ops review; separate opportunities; existing matching/proposals; no fake AI/provider data; EN+AR.



## Public website and unified feedback (2026-12-26)

- Restored the original homepage hero and its background. The remaining public homepage, marketing pages, discovery start page, authentication presentation, and footer use the calm, compact styling of the internal workspace, with unified panels, lists, and a clearly labeled interactive example project. Public pages use no decorative photographs or hover effects.
- Removed public staff and operations entry points; authorized staff retain their internal navigation.
- Public header and secondary navigation links use 16px text, matching the Sign in and Create account buttons. Hovered links turn green, and the current page remains green and bold, without a background or border.
- Unified language selection around the globe pill in `frontend/src/components/LanguageSwitcher.tsx`. The footer uses a white Blinkera mark.
- Mounted Sonner in the locale layout. Redirect flashes, inline action feedback, and live notifications use Sonner; `frontend/src/lib/user-message.ts` replaces technical errors with localized user-facing messages.
- Verification: frontend typecheck and focused lint passed; `tests/user-message.test.ts` passed (4 tests). Browser checks covered 13 public routes in English and Arabic on desktop and mobile, plus preview tabs, FAQs, the discovery questionnaire, navigation, language switching, and hover states. The earlier feedback implementation was also checked with a failed login.

## Provider intelligence ecosystem (2026-12-26)

### Audit and data model

The previous provider system stored basic profiles, categories, capabilities, portfolio, work history, and verification records, and connected providers to existing opportunities, proposals, negotiations, agreements, messaging, and reviews. It did not distinguish individual professionals from organizations, provide a product and service catalog, track capacity and availability freshness, store encrypted registration data, or retain detailed matching evidence. The new ecosystem extends those modules and the existing category taxonomy.

- Additive migration `database/drizzle/0042_provider_intelligence_ecosystem.sql` adds 35 tables defined in `database/src/provider-ecosystem-schema.ts`. `0043_provider_base_taxonomy.sql` inserts missing base categories, provider types, and category-capability mappings without overwriting existing rows. Both were applied to the local development database and an isolated local verification database. Production was not migrated by this work.
- Domain rules: `shared/domain/src/provider-ecosystem.ts`, `provider-intelligence.ts`, and `provider-commercial.ts`.
- Persistence and authorization: `database/src/provider-eco-*.ts`, exported through `database/src/provider-ecosystem.ts`.
- HTTP boundary: `frontend/src/app/api/provider-ecosystem/`, with validated operations, origin checks, and server-side organization membership and role checks.

### Workflows

- `/provider-start` lets a user register as an individual or an organization, or join an organization by invitation. Provider signup now leads here.
- `/provider/workspace/[section]` contains the dashboard, saved eight-step onboarding, profile, catalog, capabilities and availability, work history, portfolio, verification, commercial preferences, opportunities, proposals, AI assistant, reputation, billing, and team settings. Capacity and offering fields adapt to manufacturing, supply, services, logistics, software, and construction. Legacy provider pages redirect to this workspace.
- Public profiles are at `/providers/[slug]`. Providers control field and record visibility. Registration and tax identifiers and uploaded file contents are encrypted with AES-256-GCM. Set `BLINKERA_PROVIDER_ENCRYPTION_KEY` (at least 32 characters) for a dedicated key; otherwise the key is derived from `BETTER_AUTH_SECRET`. Retain the key used to write existing data, because changing it makes that data unreadable.
- Verification requires an uploaded file and an Operations review. `/admin/providers` supports provider search, bulk review, clarification requests, audited corrections, account restrictions, matching history, and category mapping.
- Matching (`provider-intelligence-v1`) is deterministic and stores explanations and evidence. It classifies providers as eligible, potentially eligible, or ineligible. Capacity and availability are fresh for 30 days, aging through 90 days, and stale afterwards.
- `/provider-deals` and `/provider-deals/[proposalId]` connect providers, buyers, and Operations for versioned proposals, comparisons, clarification, negotiation, bilateral agreements, completion, optional work-history entries, and moderated reviews.
- The provider assistant (`ai/src/provider-assistant.ts`, prompt `provider-assistant-v2`) uses the configured live model, validates structured output, checks source references, and saves suggestions only after provider confirmation.
- Provider fee plans support subscriptions, qualified access, connection fees, other approved fees, and hybrid pricing. Plans are created inactive and require finance approval. Provider invoices are separate from buyer service fees. Project payments remain directly between buyer and provider.

### Verification

- `tests/provider-intelligence.integration.test.ts` covers ten provider types, individual and organization onboarding, confidentiality, verification, invitations, matching, billing, proposal revisions, agreements, reviews, AI confirmation, expiration, and suspension.
- Live verification used an isolated local PostgreSQL database. Browser and HTTP checks covered onboarding, uploads, Operations verification, opportunity matching, proposal submission and revision, negotiation, bilateral agreement acceptance, completion, work history, reviews, live AI suggestions and document extraction, and access restrictions.
- A browser scan of 58 provider, buyer, and Operations page views in English desktop and Arabic mobile found no horizontal overflow or page errors. `frontend/e2e/smoke/provider-ecosystem.spec.ts` passed all four Playwright tests.
- Provider fee plans remain inactive by default. Enabled provider billing was tested in the integration suite; a live Stripe payment was not performed.
- The production web build, frontend typecheck, and focused lint passed. The workspace-wide typecheck reported errors in existing database scripts under `database/scripts`. The full test run also had two failures in existing AI tests (`ai-intelligence-golden` and `ai-project-analysis`); the database and provider failures and the four test files interrupted by memory exhaustion were rerun successfully after correcting test fixtures.

### Shared workflow privacy follow-up

- Fee-term acceptance is limited to owners and administrators of the agreement's parties, and each party reads only its own fee terms. Transaction details require current membership and finance read permission.
- Messaging shows the buyer's project budget and buyer service fee only to authorized buyers and Operations. Providers see only a budget explicitly disclosed for the linked opportunity. Forwarded internal messages remain internal, and attachments of deleted messages cannot be downloaded.
- Generated opportunity briefs omit budgets and internal analysis. Generic platform checkout validates the payer's role and organization type, requires the pricing rule to match the payment purpose, and rejects percentage fees based on a caller-supplied reference amount.
- Organization creation respects the type selected in the form. Recovery after a failed creation is limited to the owner of an existing non-platform organization.

### Operations and finance follow-up

- Operations can correct an existing provider field with a required reason. Corrections record the reviewer, previous and new values, and provenance, and require renewed verification. Sensitive audit values are encrypted. Providers retain control over publishing their information.
- Operations matching history displays the stored explanation for each result and includes provider organizations that have not yet created a profile.
- Provider finance members can view their team, billing, and a limited list of opportunities for fees, without access to the full provider profile.
- Providers can dismiss an individual AI suggestion while keeping the remaining suggestions. These flows passed integration tests, focused lint, frontend type checking, and browser checks in the isolated test environment.

### Profile privacy and onboarding follow-up

- Onboarding stores the exact current step on the server and distinguishes completed steps from skipped optional steps. Saving a position does not mark that step as completed.
- Public profile responses and directory listings omit a hidden display name. Providers can separately hide the title, type, issuer, and expiration date of a published verified credential.
- Switching an organization to an individual account retains previously saved company details privately. Those details are excluded from public individual profiles and from the AI assistant's context, and become available again when switching back to an organization.
- Verification: 22 provider integration tests, frontend type checking, and focused lint passed. Browser checks in the isolated environment covered English desktop and Arabic mobile onboarding, profile privacy, and account switching.

### Related category matching

- Publishing and later provider synchronization now match related categories when the published opportunity supports the relationship. A generic manufacturing opportunity for clothing can reach apparel manufacturers and fabric suppliers whose materials fit the project. These related matches remain potentially eligible pending clarification, and other mandatory constraints still apply.
- Notifications for matches created after publication are attributed to the opportunity publisher, so the provider receives them even when opening their own workspace triggers synchronization.
- Verification: 36 tests passed across related matching, opportunity integration, and provider integration suites; type checking and focused lint passed.

### Provider workspace entry points

- The sidebar, account menu, personal profile, and account page link signed-in users to provider registration or to their existing provider business profile. The public `/for-providers` page and the provider join and registration routes send verified signed-in users directly to the same destination.
- Provider registration shows a provider-specific sidebar for users who have not yet created a provider account. The provider sidebar includes capabilities and work history.
- Verified with frontend type checking, focused lint, and browser tests covering a new user, an existing provider, a buyer, Operations, and Arabic mobile.

### Proposal, clarification, and provider fee follow-up

- Providers can save incomplete proposal drafts and resume them later. Submitting still requires all mandatory fields. Saving a revision as a draft creates a private version and leaves the submitted proposal, shortlist, and pending agreements unchanged until the revision is submitted. Migration `database/drizzle/0044_provider_incomplete_proposal_drafts.sql` makes the validity date optional for drafts and requires it for submitted proposals. It was applied to both local databases only.
- Buyers see only released submitted proposal versions, their related audit history, and attachments explicitly shared with them. Providers can share a private proposal attachment after submission.
- Buyers can answer provider clarification questions before shortlisting through anonymized threads that hide contact details and attachments. Negotiation opens only for shortlisted or accepted proposals.
- Hybrid provider fee plans separate qualified-access fees, required before a proposal, from connection fees, required before the final agreement. A shortlisted provider can confirm a connection fee after the opportunity closes, unless it was cancelled. Provider fees remain inactive until approved.
- Verification: 24 provider integration tests, frontend type checking, and focused lint passed. Browser checks in the isolated environment covered incomplete drafts, early buyer clarification, private revision drafts, attachment sharing, and a connection fee after opportunity closure, plus the Arabic mobile proposal page.

### Google Sign-In (2026-12-27)

- Google Identity Services is an additional sign-in method on the English and Arabic login and registration pages. Set `GOOGLE_CLIENT_ID` in `frontend/.env` (and in the deployment environment) to enable it. The ID-token popup flow requires no Google client secret. Add each application origin, such as `http://localhost:3000`, to the OAuth web client's authorized JavaScript origins in Google Cloud Console.
- `GET /api/auth/google/challenge` issues a single-use nonce bound to an HttpOnly cookie. `POST /api/auth/sign-in/google` verifies the Google ID token with Google's `google-auth-library`, including signature, audience, issuer, and expiration, and issues the existing Better Auth session cookie. Google tokens are not stored.
- Google identities use the existing `account` table with `provider_id = google` and the Google subject as `account_id`; no migration is required. Existing passwords, organization memberships, and roles are preserved.
- Both the Google email and the existing Blinkera email must be verified before linking. Gmail and Google Workspace accounts link automatically to a verified account with the same email. For other email domains, the user must sign in to Blinkera and link Google from `/account/preferences`. Google-only users can add a password through the existing password recovery flow.
- Verification: 11 Google authentication integration tests and the existing authentication integration test passed using locally signed test tokens. Browser checks covered desktop and Arabic mobile rendering, invalid-token errors, duplicate-submission prevention, and mocked success. A real Google account sign-in remains blocked until `http://localhost:3000` is added to the authorized JavaScript origins.
