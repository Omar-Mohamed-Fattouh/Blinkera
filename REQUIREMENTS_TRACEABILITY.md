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
| RT-08 | Orgs + memberships | `/account` `/organizations/new` | DB + UI | PARTIALLY_IMPLEMENTED | Invite UI missing (BL-025) | P3 |
| RT-09 | Buyer projects + analysis | `/projects*` | DB + AI adapters | PARTIALLY_IMPLEMENTED | Honesty + NLP quality | P1 |
| RT-10 | Discovery + blueprint | `/discover*` | AI + DB | PARTIALLY_IMPLEMENTED | Verify handoff to projects | P1 |
| RT-11 | Blueprint → project prefill | `/projects/new?fromDiscovery=` | `loadBlueprintProjectDefaults` | PARTIALLY_IMPLEMENTED | Verify E2E; don’t rebuild | P1 |
| RT-12 | Ops publish + shortlist | `/admin*` | Working desk | PARTIALLY_IMPLEMENTED | Pagination BL-010 | P2 |
| RT-13 | Provider profile + matching | `/provider*` `/opportunities` | Working | PARTIALLY_IMPLEMENTED | Deeper analytics later | P2 |
| RT-14 | Proposals + evaluation | `/proposals*` `/admin/proposals*` | Deterministic + optional OpenAI | PARTIALLY_IMPLEMENTED | Keep labels | P2 |
| RT-15 | Comms tickets + unlock chat | `/messages` `/support` `/ops/inbox` | CFM migrations | PARTIALLY_IMPLEMENTED | Attachment storage later | P2 |
| RT-16 | Progressive commission + finance | `/finance*` | Domain + UI | PARTIALLY_IMPLEMENTED | Live Paymob missing | P2 |
| RT-17 | CEO intelligence | `/blinkera-ceo` | Live SQL counts | PARTIALLY_IMPLEMENTED | No forecasts | P2 |
| RT-18 | Platform admin users/categories | — | Missing | NOT_IMPLEMENTED | BL-014 | P2 |
| RT-19 | Nest owns marketplace API | `backend` health/me only | Architecture audit | PARTIALLY_IMPLEMENTED | `marketplaceApi: not_migrated`; CIP-5 | P1 |
| RT-20 | Live payments | Payment port sandbox | Code | MOCKED / NOT_IMPLEMENTED | Auto sandbox confirm is P0 to gate | P0 |
| RT-24 | Server-side authz defense-in-depth | `access.ts` + actions | Auth audit | PARTIALLY_IMPLEMENTED | Elevate BFF role checks before DB | P0 |
| RT-25 | Role-aware staff navigation | `DashboardShell` / `workspace.ts` | Auth audit | PARTIALLY_IMPLEMENTED | Finance/CEO must not see ops-only links | P1 |
| RT-26 | Finance/support provisioning | seed + invites | Auth audit | NOT_IMPLEMENTED | Extend invite roles + seed | P1 |
| RT-27 | No database→AI inversion | `database` deps | Architecture audit | NEEDS_REARCHITECTURE | Move AI orchestration to backend/worker | P1 |
| RT-21 | Design system quiet premium | `globals.css` | Tokens exist | PARTIALLY_IMPLEMENTED | Document + tighten CIP-2 | P2 |
| RT-22 | EN/AR RTL | layout + messages | Working | PARTIALLY_IMPLEMENTED | Keep parity on new pages | P2 |
| RT-23 | Playwright smoke / a11y / SEO | — | Missing | NOT_IMPLEMENTED | BL-012/016/017 | P3 |

## OPEN backlog fold-in

BL-010, BL-012–017, BL-020, BL-025 remain OPEN per improvement backlog — tracked here, not duplicated as a competing roadmap.
