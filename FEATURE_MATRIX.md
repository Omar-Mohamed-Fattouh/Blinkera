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
