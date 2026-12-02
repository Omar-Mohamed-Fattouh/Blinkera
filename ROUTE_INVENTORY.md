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
