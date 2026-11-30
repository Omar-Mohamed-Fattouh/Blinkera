# Feature Completeness Matrix

Status vocabulary: NOT_STARTED | PLACEHOLDER | MOCKED | PARTIAL | IMPLEMENTED | TESTED | VERIFIED | BLOCKED

| Feature | Role | Frontend | Backend | Database | Integration | Testing | Overall | Evidence | Missing work |
|---|---|---|---|---|---|---|---|---|---|
| Register / login / logout | all | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Better Auth | TESTED (integration) | **VERIFIED** | auth-actions, auth tests | MFA, social login |
| Email verification | all | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Outbox only | PARTIAL | **PARTIAL** | EMAIL_DELIVERY=outbox | Real SMTP/provider |
| Password reset | all | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Outbox | PARTIAL | **PARTIAL** | | Real email |
| Create org + kind | customer/provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Better Auth | PARTIAL | **IMPLEMENTED** | organizations/new | Platform org self-serve blocked (by design) |
| Invites / membership | org admin | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Better Auth | PARTIAL | **IMPLEMENTED** | | Richer RBAC families |
| Workspace hub / role shells | all | IMPLEMENTED | n/a | n/a | — | — | **IMPLEMENTED** | AuthShell areas | — |
| Request intake drafts | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Next route | TESTED | **IMPLEMENTED** | drafts API, requirement-engine tests | Attachments |
| Private projects CRUD | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Server actions | TESTED | **VERIFIED** | projects tests + browser log | — |
| Deterministic analysis | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Domain fn | TESTED | **VERIFIED** | project-analysis.ts | Live AI |
| Analysis item decisions / approve | customer | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Actions | PARTIAL | **VERIFIED** | browser log | — |
| Live AI analysis | customer/ops | NOT_STARTED | NOT_STARTED | PARTIAL (enum) | BLOCKED (no key/impl) | NOT_STARTED | **NOT_STARTED** | openai unused | Adapter + validation |
| Provider profile list/unlist | provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Actions | PARTIAL | **IMPLEMENTED** | provider pages | Verification KYC |
| Provider directory | verified users | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | DB list | PARTIAL | **IMPLEMENTED** | /providers | Search/filters |
| Ops prepare opportunity | ops | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | admin-actions | TESTED | **VERIFIED** | opportunities tests + browser | Edit brief UI depth |
| Publish + category match | ops | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | publishOpportunity | TESTED | **VERIFIED** | evaluateProviderEligibility | Location/capacity/certs |
| Provider see matched opps | provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | Queries | TESTED | **VERIFIED** | | Invite workflow |
| Proposal draft/submit/withdraw | provider | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | proposal-actions | PARTIAL | **VERIFIED** | browser log | Docs upload, revise UX |
| Admin list proposals | ops | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | listProposalsForOps | PARTIAL | **PARTIAL** | list UI only | Decisions |
| Proposal scoring | ops | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | NOT_STARTED | **NOT_STARTED** | NEXT_TASKS | Deterministic weights |
| Shortlist + override reason | ops | NOT_STARTED | NOT_STARTED | PARTIAL (status enum) | — | NOT_STARTED | **NOT_STARTED** | statuses exist | Services + UI + perms |
| Customer recommendations | customer | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Gate on shortlist |
| Negotiation / messaging | both | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| Agreements | both/ops | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Disclosures |
| Commissions / fees | ops/finance | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Policy engine |
| Payments / Paymob | finance | NOT_STARTED | NOT_STARTED | NOT_STARTED | BLOCKED | — | **BLOCKED** | docs blockers | Provider + legal |
| Invoices / refunds / settlements | finance | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Ledger |
| Milestones / execution | both | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| Disputes / reviews | both/ops | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| Notifications | all | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | |
| File attachments | all | NOT_STARTED | NOT_STARTED | NOT_STARTED | — | — | **NOT_STARTED** | | Storage + ACL |
| Nest domain APIs | system | PLACEHOLDER | PARTIAL | n/a | — | health/me only | **PARTIAL** | AppModule | Migrate aggregates |
| BullMQ product jobs | system | n/a | PARTIAL | n/a | Redis | worker smoke in CI | **PARTIAL** | category sync only | Analysis/notify jobs |
| i18n AR/EN | all | IMPLEMENTED | n/a | n/a | next-intl | typecheck | **IMPLEMENTED** | messages + browser | Server message i18n |
| Category catalog sync | system | n/a | IMPLEMENTED | IMPLEMENTED | Worker | CI smoke | **IMPLEMENTED** | worker queue | — |

## Workflow coverage vs product narrative (23 steps)

| Steps 1–8 (submit→approve analysis→ops review) | Largely **IMPLEMENTED/VERIFIED** (ops review = prepare opportunity) |
| Steps 9–13 (opportunity→match→propose) | **VERIFIED** for category match + propose |
| Steps 14–18 (evaluate→recommend→select) | **NOT_STARTED** |
| Steps 19–23 (agree→pay→execute→dispute) | **NOT_STARTED / BLOCKED** |
