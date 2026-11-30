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
