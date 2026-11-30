# Database ERD (target + current)

ORM: **Drizzle** on PostgreSQL (ADR 0005).  
This document describes the **target** relational model. Tables marked **EXISTS** are in the current schema.

## 1. Current schema (EXISTS)

```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER ||--o{ ACCOUNT : has
  USER ||--o{ MEMBER : joins
  ORGANIZATION ||--o{ MEMBER : has
  ORGANIZATION ||--o{ INVITATION : issues
  ORGANIZATION ||--o{ PROJECT : owns
  ORGANIZATION ||--o| PROVIDER_PROFILE : has
  PROJECT ||--o{ PROJECT_EVENT : audits
  PROJECT ||--o{ REQUEST_DRAFT : attaches
  DRAFT_SESSION ||--o{ REQUEST_DRAFT : owns_anonymous
  CATEGORY ||--o{ REQUEST_DRAFT : classifies
  CATEGORY ||--o{ PROVIDER_PROFILE_CATEGORY : tags
  PROVIDER_PROFILE ||--o{ PROVIDER_PROFILE_CATEGORY : has
  PROVIDER_PROFILE ||--o{ PROVIDER_PROFILE_CAPABILITY : has
  REQUEST_DRAFT ||--o{ REQUEST_DRAFT_CAPABILITY : has
  REQUEST_DRAFT ||--o{ REQUEST_DRAFT_EVENT : audits
```

## 2. Target marketplace additions (NOT EXISTS yet)

```mermaid
erDiagram
  ORGANIZATION ||--o| CUSTOMER_PROFILE : customer
  ORGANIZATION ||--o| PROVIDER_PROFILE : provider
  PROJECT ||--o{ PROJECT_REQUIREMENT : contains
  PROJECT ||--o{ PROJECT_ATTACHMENT : files
  PROJECT ||--o{ PROJECT_ANALYSIS : ai
  PROJECT ||--o{ OPPORTUNITY : publishes_as
  OPPORTUNITY ||--o{ OPPORTUNITY_INVITATION : invites
  OPPORTUNITY ||--o{ PROVIDER_MATCH : matches
  OPPORTUNITY ||--o{ PROPOSAL : receives
  PROPOSAL ||--o{ PROPOSAL_VERSION : versions
  PROPOSAL ||--o{ PROPOSAL_EVALUATION : evaluated
  OPPORTUNITY ||--o{ RECOMMENDATION : shortlists
  RECOMMENDATION ||--o{ AGREEMENT : accepts
  AGREEMENT ||--o{ COMMERCIAL_TRANSACTION : books
  COMMISSION_POLICY ||--o{ COMMISSION : applies
  COMMERCIAL_TRANSACTION ||--o{ PAYMENT : settles
  COMMERCIAL_TRANSACTION ||--o{ COMMISSION : earns
  AGREEMENT ||--o{ MILESTONE : tracks
  PROJECT ||--o{ CONVERSATION : discusses
  USER ||--o{ AUDIT_LOG : acts
```

## 3. Entity notes

### Identity (EXISTS + extensions)
- Extend `organization` with `kind`, optional legal metadata.
- Keep Better Auth table shapes compatible.
- Future: `permission` overrides / platform role assignments if membership roles are insufficient.

### Provider (partial EXISTS)
- Add verification, certifications, portfolio, availability, MOQ/capacity fields.
- Separate verification status from directory `listed`.

### Project / requirements (partial EXISTS)
- Expand project fields: currency, locations, quantities, certifications, payment preferences.
- Attachments → document service with ownership and signed URLs.
- Analysis / clarification tables store AI outputs with schema version + confidence + approval state.

### Marketplace (NOT EXISTS)
- `opportunity`, `opportunity_invitation`, `provider_match`
- `proposal`, `proposal_version`, scores/evaluations
- Negotiation and recommendation records with actor + rationale

### Commercial (NOT EXISTS)
- Immutable-leaning ledger: payment intents, payments, allocations, commissions, invoices, refunds, settlements, reconciliation
- `commission_policy` versioned; transaction stores policy id used

### Execution & comms (NOT EXISTS)
- Milestones, disputes, reviews, conversations, notifications

### AI ops (NOT EXISTS)
- `prompt_version`, `ai_usage_record`, `ai_evaluation`

## 4. Indexing & integrity principles

- Foreign keys on all tenant-owned resources  
- Unique constraints for membership, slugs, external payment ids  
- Check constraints for status enums  
- Indexes on `(organization_id, created_at)`, opportunity status, proposal opportunity_id  
- Transactions around attach/publish/accept/pay transitions  

## 5. Migration policy

1. Change Drizzle schema  
2. `pnpm run db:generate`  
3. Review SQL (no silent destructive drops)  
4. Apply in CI and local  
5. Extend PGlite integration tests  

JSONB only for genuinely flexible payloads (e.g., validated AI analysis documents), not as a substitute for relational money or membership.
