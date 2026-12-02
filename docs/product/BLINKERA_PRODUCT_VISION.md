# Blinkera product vision

**Updated:** 2026-12-01  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](../../BLINKERA_MASTER_EXECUTION.md)

## Promise

Tell Blinkera what you want to achieve. The platform understands what you need, identifies the right providers across categories, helps compare real proposals, and guides execution — without requiring the customer to know business terminology or procurement.

Blinkera is **not** only a product marketplace, supplier directory, freelance board, or chatbot.

## Core domain split

| Aggregate | Meaning |
|---|---|
| **Business Project** | One customer goal / idea / problem |
| **AI Analysis** | Structured understanding with facts vs inferences |
| **Requirement** | One identified need inside the project (software, marketing, legal, manufacturing, …) |
| **Opportunity** | Publishable sourcing post for **one** approved requirement (or linked set) |
| **Proposal** | Provider offer against one opportunity |
| **Evaluation / Recommendation** | Per-opportunity scoring and shortlist |
| **Transaction / Commission** | Commercial record after selection |

A project may produce **many** requirements and **many** opportunities. Providers only see the opportunity matching their categories.

## Journey (target)

1. Customer explains outcome in plain language  
2. AI extracts needs + categories + gaps (human-reviewed)  
3. Operations edits/approves requirements and publishes opportunities  
4. Matched providers propose per opportunity  
5. AI evaluates proposals **per category/opportunity**  
6. Operations shortlists; customer decides  
7. Blinkera records agreements and commissions honestly (no fake escrow)

## Implementation note

Existing code still completes a thinner path (often one primary category). Migration to multi-requirement publishing is incremental and tracked in the master execution file.
