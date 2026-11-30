# Blinkera — Product Requirements Document

**Version:** 2026-11-30  
**Status:** Authoritative product intent for engineering  
**Source:** Master engineering directive (managed B2B brokerage)

## 1. Product summary

Blinkera is an AI-powered **managed B2B marketplace and business brokerage** platform. Customers describe projects; Blinkera structures requirements, distributes opportunities to eligible providers, collects proposals, supports AI-assisted evaluation, and enables Blinkera staff to recommend options. Revenue comes from configurable brokerage commissions and service fees.

Blinkera is the **intermediary and marketplace operator**, not automatically the manufacturer or executor. Contracting parties and Blinkera’s role must be disclosed and configurable. AI is an operational intelligence layer; it does not independently execute commercial transactions.

## 2. Actors

| Actor | Needs |
|---|---|
| Customer (individual or organization) | Submit projects, approve requirements, compare recommendations, track execution |
| Provider organization | Maintain profile/verification, receive opportunities, submit/revise proposals, settle commissions |
| Blinkera internal staff | Review AI output, publish opportunities, shortlist, negotiate, manage fees and payments |
| Platform administrators | Categories, fee policies, roles, prompts, audit, system health |

## 3. End-to-end workflow (required)

1. Customer registration and organization setup  
2. Project submission (structured + natural language; drafts; attachments)  
3. AI project analysis with confirmed vs suggested vs missing separation; customer approval of AI changes  
4. Internal opportunity preparation; no publish without authorization  
5. Provider distribution (auto/manual/private/public; sanitized briefs)  
6. Provider proposals with revision history  
7. Deterministic scoring + AI qualitative evaluation; human approval required for shortlist/final recommendation  
8. Customer recommendation presentation and decision  
9. Agreement, fee calculation, payment obligations, milestones  
10. Execution, disputes, completion, commission reconciliation  

## 4. Functional requirement groups

See `docs/progress/REQUIREMENTS_CHECKLIST.md` for the tracked checklist. Groups:

- Identity, tenancy, RBAC  
- Customer and provider management / verification  
- Projects, requirements, documents  
- AI analysis and evaluation  
- Opportunities, matching, invitations  
- Proposals and negotiations  
- Recommendations and agreements  
- Payments and commissions  
- Execution (milestones, disputes, reviews)  
- Admin, analytics, audit  
- Public marketing site and localized UX  

## 5. Non-functional requirements

- Strict TypeScript; server-side authorization; tenant isolation  
- Decimal-safe money; auditable financial events  
- Prompt versioning, structured AI outputs, injection protections  
- WCAG 2.2 AA target; EN + AR readiness; responsive layouts  
- Observability: structured logs, correlation IDs, job monitoring  
- No fake payments, fake AI, or success-shaped fallbacks  

## 6. Out of scope until verified

- Claiming production payment readiness without provider approval and E2E evidence  
- Claiming escrow / fund custody without licensed arrangement  
- Invented legal certifications  

## 7. Current product gap (honest)

Working today: accounts/orgs, private projects, request drafts, basic provider directory listing.  
Not working: AI analysis, opportunities, proposals, evaluation, recommendations, agreements, payments, admin console, NestJS API.
