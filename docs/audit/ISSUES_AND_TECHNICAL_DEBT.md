# Issues & Technical Debt

Severity: CRITICAL | HIGH | MEDIUM | LOW | INFORMATIONAL

| ID | Description | Severity | Affected | Evidence | Business impact | Technical impact | Recommended solution | Dependencies |
|---|---|---|---|---|---|---|---|---|
| TD-01 | Nest API does not own marketplace domains | HIGH | `apps/api`, web server actions | AppModule only health/me | Cannot scale API clients / mobile cleanly | Dual backend confusion | Incremental Nest modules + contract tests; keep Next until cutover | ADR 0004 |
| TD-02 | Live AI absent while product branded AI-assisted | CRITICAL (integrity) | analysis, prompt-registry, env | deterministic_dev only | Mis-selling risk | Fake capability pressure | Keep labels honest; add openai adapter later with Zod + approval | Credentials, eval harness |
| TD-03 | Proposal shortlist/accept statuses unused | HIGH | proposals schema/domain, admin UI | No admin transition actions | Offline awards break audit trail | Dead enum paths | Implement evaluate/shortlist services + UI | Platform permissions |
| TD-04 | Matching = listed + category only | HIGH | `evaluateProviderEligibility` | opportunities.ts domain | Poor brokerage quality | False confidence in “distribution” | Add deterministic filters (geo, capacity) before AI rank | Provider profile fields |
| TD-05 | No customer recommendation surface | HIGH | frontend/backend/db | Missing routes/tables | Core value prop incomplete | — | Build after shortlist | TD-03 |
| TD-06 | No commercial/finance subsystem | HIGH | entire stack | No tables | No revenue capture in-product | — | Fee policy + ledger design after accept flow | Legal/Paymob |
| TD-07 | Production email not integrated | HIGH | auth email | outbox mode | Users cannot verify in real envs | Security/process | Provider adapter; keep outbox for local | SMTP/API vendor |
| TD-08 | README / inventory lag behind opportunities, proposals, i18n | MEDIUM | `README.md`, PROJECT_FULL_INVENTORY | Text vs PROJECT_STATUS | Onboarding confusion | Wasted audit time | Update docs to match VERIFIED slice | None |
| TD-09 | Worker only syncs categories | MEDIUM | `packages/worker` | queue.ts | Async workflows unavailable | Sync request latency later | Add jobs when needed (notify, analysis) | Redis |
| TD-10 | Prompt registry dead code path | LOW | `prompt-registry.ts` | unused by runtime | Suggests AI exists | Noise | Wire or document as future-only | AI adapter |
| TD-11 | Root `drizzle/` vs package migrations | LOW | `/drizzle`, `packages/database/drizzle` | dual trees | Wrong migrate path risk | Operator error | Document SoT; archive root if unused | Verify references |
| TD-12 | No automated E2E for verified journey | MEDIUM | tests/, CI | manual log only | Regressions possible | CI false confidence | Playwright happy path | Stable seed users |
| TD-13 | Platform permissions lack proposal evaluate | MEDIUM | authorization.ts | platformPermissions list | Cannot encode ops RBAC for scoring | — | Extend platform permission set | TD-03 |
| TD-14 | File/document attachments missing | MEDIUM | schema, UI | no tables | Weak RFQ quality | — | Object storage + ACL | Security review |
| TD-15 | In-memory Better Auth rate limits | MEDIUM | auth config | security.md | Weak under multi-instance | Abuse | Redis-backed limiter | Infra |
| TD-16 | Analysis summary may leak into public brief | MEDIUM | `buildOpportunityPublicBrief` | includes analysisSummary | Over-disclosure to providers | Privacy | Sanitize/exclude internal notes | Product policy |
| TD-17 | Category inference by English token overlap | LOW | project-analysis.ts | inferCategorySlug | Weak AR categorization | Bad suggestions | Improve taxonomy / bilingual tokens | i18n |
| TD-18 | No Nest/OpenAPI for proposals — clients must use cookies/actions | INFORMATIONAL | architecture | — | Partner integration hard | — | Nest REST later | TD-01 |
| TD-19 | Docker Compose historically unverified in some envs | MEDIUM | docker-compose, progress blockers | PROJECT_STATUS | Onboarding friction | — | Document local Postgres :5433 alternative | Ops |
| TD-20 | i18n not pushed to remote (if local-only) | INFORMATIONAL | git | prior session notes | Team sync risk | — | Commit/push when requested | User action |
| TD-21 | Server action flash messages not localized | HIGH | `FormMessage`, `*-actions.ts` | English `redirectWithMessage` strings on `/ar` | Arabic UX broken after submit | Dual language debt | Message catalogs for notices + keyed redirects | i18n |
| TD-22 | `/intake` orphaned from nav | MEDIUM | `workspace.ts`, intake page | No nav entry | Feature undiscoverable | Dead product path | Add customer nav link or merge into projects | Product decision |
| TD-23 | Architecture/progress docs contradict PROJECT_STATUS | MEDIUM | REQUIREMENTS_CHECKLIST, IMPLEMENTATION_ROADMAP, ERD, DOMAIN_MODEL, SYSTEM_DESIGN | Mark opportunities/analysis as missing while migrations 0003–0005 exist | False planning | Audit noise | Refresh those docs from PROJECT_STATUS | None |
| TD-24 | `OPENAI_API_KEY` in `.env.example` but not parsed in `@blinkera/config` | LOW | `.env.example`, `packages/config/src/env.ts` | Key unused | Confusion | Dead config | Parse only when adapter lands | AI phase |

## Debt themes

1. **Capability honesty** (AI, matching richness, finance claims)  
2. **Topology migration** (Next → Nest)  
3. **Workflow completion** (evaluate → recommend → agree → pay)  
4. **Operational readiness** (email, secrets, E2E, Docker)
