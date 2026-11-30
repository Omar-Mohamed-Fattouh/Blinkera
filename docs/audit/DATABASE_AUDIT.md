# Database Audit

**ORM:** Drizzle (ADR 0005)  
**Migrations:** `packages/database/drizzle/0000_*.sql` … `0005_proposals.sql`  
**Engine (local/CI):** PostgreSQL 18; tests also use PGlite.

## Tables present (CONFIRMED from `schema.ts`)

### Identity & tenancy
| Table | Notes |
|---|---|
| `user` | Better Auth |
| `session` | includes active organization |
| `account` | credentials |
| `verification` | email tokens |
| `organization` | includes `kind` customer\|provider\|platform |
| `member` | role owner\|admin\|member |
| `invitation` | org invites |
| `email_messages` | local outbox |

### Catalog & drafts
| Table | Notes |
|---|---|
| `categories` | hierarchical slug/label |
| `draft_sessions` | anonymous hashed tokens |
| `request_drafts` | unpublished intake |
| `request_draft_capabilities` | related rows |
| `request_draft_events` | audit |

### Projects & analysis
| Table | Notes |
|---|---|
| `projects` | org-scoped; status check constraint |
| `project_events` | lifecycle audit |
| `project_analyses` | adapter ∈ {deterministic_dev, openai} |
| `project_analysis_items` | kind/decision checks |

### Opportunities
| Table | Notes |
|---|---|
| `opportunities` | 1:1 unique on `project_id` |
| `opportunity_matches` | provider org + eligibility reason |
| `opportunity_events` | created/published/matched/… |

### Proposals
| Table | Notes |
|---|---|
| `proposals` | unique (opportunity, provider org) |
| `proposal_versions` | versioned commercial fields |
| `proposal_events` | created/revised/submitted/withdrawn/… |

### Providers
| Table | Notes |
|---|---|
| `provider_profiles` | draft\|listed |
| `provider_profile_categories` | M2M categories |
| `provider_profile_capabilities` | free-text capabilities |

## Money representation

`proposal_versions.price_amount` is `varchar` with SQL regex `^[0-9]+(\.[0-9]{2})?$` and app-side `normalizeMoneyAmount`.  
**CONFIRMED:** not floating-point. Good for the slice. Not a full ledger.

Currency: 3-letter uppercase check; default `EGP`.

## Integrity strengths

- FKs with restrict/cascade choices on sensitive parents.
- Check constraints for statuses, adapters, analysis kinds.
- Unique constraints prevent duplicate opportunity per project and duplicate proposal per provider/opportunity.
- Indexes on org/project/opportunity listing paths.

## Missing entities (product workflow)

| Domain entity | Status |
|---|---|
| Customer profiles (beyond org) | NOT_STARTED |
| Provider verification / certifications | NOT_STARTED |
| Project attachments / file store | NOT_STARTED |
| Clarification threads | PARTIAL (analysis items only) |
| Invitation campaigns beyond auto-match | NOT_STARTED (`invited` match status exists unused in UI flow) |
| Proposal evaluations / scores | NOT_STARTED |
| Recommendations to customers | NOT_STARTED |
| Negotiations / conversations | NOT_STARTED |
| Agreements | NOT_STARTED |
| Commissions / fee policies | NOT_STARTED |
| Invoices / payments / refunds / settlements | NOT_STARTED |
| Milestones | NOT_STARTED |
| Notifications | NOT_STARTED |
| Disputes / reviews | NOT_STARTED |
| AI usage / token ledger | NOT_STARTED |
| Soft deletes | Generally absent (hard FKs) |

## Tenant isolation

Queries for projects/proposals/opportunities require membership + org id from **server session**, not client-supplied org id (security.md + access helpers).  

Integration tests cover account isolation patterns (`tests/auth.integration.test.ts`, `tests/database.integration.test.ts`, opportunities/projects integration).

**Residual risk:** IDOR if a future Nest endpoint accepts raw IDs without the same helpers — none exist yet for marketplace.

## Migration health

- Sequential 0000–0005 with meta snapshots.
- No destructive “drop everything” migrations observed in names/list.
- Schema drift: root `drizzle/` folder may confuse operators — treat `packages/database/drizzle` as SoT.

## Schema vs workflow fit

Database **supports** the implemented slice well. It **does not yet support** the full brokerage journey. Status enums on proposals anticipate shortlist/accept before application services exist — forward-looking but incomplete.

## Verdict

Database architecture for the built core: **sound**. Completeness vs full product: **early**. Do not add float money columns; extend with ledger tables when finance starts.
