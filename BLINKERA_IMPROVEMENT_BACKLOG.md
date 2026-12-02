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
