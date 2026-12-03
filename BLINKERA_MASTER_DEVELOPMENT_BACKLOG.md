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
