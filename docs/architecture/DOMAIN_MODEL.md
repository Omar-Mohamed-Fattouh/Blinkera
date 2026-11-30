# Domain model

## 1. Bounded contexts

| Context | Core concepts |
|---|---|
| Identity & access | User, Session, Organization, Membership, Invitation, Permission |
| Customer workspace | CustomerProfile, Project, Requirement, Attachment, Clarification, Analysis |
| Provider | ProviderProfile, Verification, Capability, Category, ServiceArea, Certification, Availability |
| Marketplace | Opportunity, Invitation, Match, Proposal, ProposalVersion, Negotiation |
| Evaluation | DeterministicScore, AiEvaluation, Recommendation, HumanReview |
| Commercial | Agreement, FeePolicy, Commission, Payment, Invoice, Settlement |
| Execution | Milestone, Deliverable, ChangeRequest, Dispute, Review |
| Communication | Conversation, Message, Notification |
| Platform ops | AuditLog, SystemSetting, PromptVersion, AiUsage |

## 2. Key aggregates and invariants

### Organization
- Has `kind`: customer | provider | platform.
- Membership required for tenant resource access.
- Deletion disabled until reviewed workflow exists.

### Project (customer)
- Belongs to one customer organization.
- Holds requirements and attachments.
- AI suggestions are not confirmed requirements until customer approval.
- Does not equal a published opportunity (ADR 0008).

### Requirement
- Derived from structured forms and/or approved AI extraction.
- Distinguishes confirmed, suggested, missing, conflicting.

### Opportunity
- Created from an approved project brief by authorized staff (or authorized automation that still requires publish approval).
- Provider-facing content is sanitized.
- Unpublished until authorization.

### Proposal
- Belongs to provider org + opportunity.
- Versions are immutable history; revisions create new versions.
- Withdrawal follows policy; status machine enforced in domain services.

### Recommendation
- Produced after scoring + human review.
- AI cannot finalize award.

### CommercialTransaction / Commission
- Fee policy version frozen at acceptance.
- Decimal-safe amounts; append-only financial events preferred.
- No silent fee mutation after acceptance.

## 3. State machines (target)

### Project workflow (directive)
`DRAFT → SUBMITTED → ANALYZING → NEEDS_CLARIFICATION → PENDING_APPROVAL → APPROVED → … → PUBLISHED/RECEIVING_PROPOSALS → … → AWARDED → IN_EXECUTION → COMPLETED` (+ `REJECTED`/`CANCELLED`/`EXPIRED` branches).

**Current code** only implements workspace statuses `draft|active|completed|cancelled`. Expansion is staged; do not force-fit marketplace states into the current four without schema changes.

### Proposal
`DRAFT → SUBMITTED → UNDER_REVIEW → … → SHORTLISTED/RECOMMENDED → ACCEPTED` (+ clarification/revision/withdrawn/rejected/expired).

### Payment / Commission
As specified in the directive; enforced in commercial services only.

## 4. Mapping from existing tables

| Existing | Maps toward |
|---|---|
| `organization` / `member` | Identity context; add `kind` later |
| `projects` | Customer Project aggregate (workspace subset) |
| `request_drafts` | Early Requirement / intake artifact |
| `provider_profiles` | ProviderProfile draft/listed; verification is separate future entity |
| `categories` | Shared taxonomy |

## 5. Anti-corruption notes

- “Listed provider” ≠ verified ≠ matched ≠ invited.  
- Deterministic draft preview ≠ AI analysis.  
- Outbox email row ≠ delivered email.
