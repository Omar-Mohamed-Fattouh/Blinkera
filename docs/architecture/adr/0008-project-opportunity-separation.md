# ADR 0008 — Project, requirement, and opportunity separation

## Status

Accepted (2026-11-30)

## Context

Current `projects` are private workspace containers with statuses `draft`/`active`/`completed`/`cancelled`. `request_drafts` are unpublished intake records. The directive’s project status machine includes marketplace publication, proposals, awards, and execution.

## Decision

Treat these as **separate aggregates**:

| Aggregate | Meaning |
|---|---|
| **Project** | Customer-owned workspace for a business need. Drafting, attachments, clarifications, and AI analysis live here. |
| **Requirement** | Structured, customer-approved facts about the project (evolves from today’s request drafts). |
| **Opportunity** | Internal/marketplace artifact created after analysis and admin approval. Sanitized provider-facing brief. |
| **Proposal** | Provider commercial offer against an opportunity. |
| **Agreement / Transaction** | Post-acceptance commercial records. |

Current project statuses remain valid for the **workspace** until the richer lifecycle is modeled. Marketplace states (`SUBMITTED`, `PUBLISHED`, `RECEIVING_PROPOSALS`, …) attach to project workflow **and/or** opportunity workflow explicitly—never by silently overloading today’s four statuses.

No opportunity is published without authorized approval. AI never auto-publishes or auto-awards.

## Consequences

- Do not rename existing project rows into opportunities.
- Publication and offers are a later vertical slice with new tables and state machines.
- Provider directory listing remains unrelated to opportunity distribution.
