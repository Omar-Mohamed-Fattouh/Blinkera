# Complete system design

**Date:** 2026-11-30  
**Authority:** [Master directive](../prompts/blinkera-master-engineering-directive.md)  
**Decisions:** [DECISIONS.md](./DECISIONS.md)

## 1. Business system

Blinkera is a managed B2B brokerage marketplace. Customers submit projects; the platform structures requirements (AI-assisted), creates internal opportunities, distributes them to eligible providers, collects proposals, supports deterministic + AI evaluation, and lets Blinkera staff recommend options. Revenue is configurable commission/service fees. Blinkera is the intermediary, not automatically the executor.

## 2. Runtime design

| Runtime | Responsibility |
|---|---|
| `apps/web` | Public site, dashboards, Server Components; interim BFF for unverified-migrated domains |
| `apps/api` | NestJS REST + OpenAPI; authz guards; business-critical modules as they migrate |
| Worker | BullMQ jobs (today `packages/worker`; Nest worker app planned) |
| PostgreSQL | System of record via Drizzle |
| Redis | Queues / future distributed rate limits |
| S3-compatible | Private documents (not yet wired) |

## 3. Control flow (target)

1. Customer authenticates (Better Auth) → active organization on session.  
2. Project + requirements created under customer org.  
3. AI analysis job writes structured, validated analysis; customer approves suggestions.  
4. Staff prepares opportunity; publish requires authorization.  
5. Matching/invitations → provider proposals (versioned).  
6. Deterministic score + AI qualitative notes → human shortlist.  
7. Customer sees approved recommendations → acceptance.  
8. Fee policy version frozen → payment Mode A or B → milestones/execution.

## 4. Cross-cutting design

- **Tenancy:** Server-loaded membership; never trust client org/role.  
- **Money:** Decimal-safe; append-leaning ledger; no fake success.  
- **AI:** Versioned prompts; Zod outputs; no auto-publish/award/pay.  
- **Observability:** Structured logs, correlation ids, job metrics (hardening phase).  
- **UX:** Enterprise monochrome; Tailwind/shadcn incremental (ADR 0006).

## 5. As-is vs to-be

**As-is:** Web owns drafts/projects/providers; API exposes `/health` + session-protected `/v1/me` boundary; no opportunities/payments/AI.  
**To-be:** Nest modules own marketplace/commercial rules; web becomes UI + thin BFF; worker hosts AI/matching/payment reconciliation jobs.

## 6. Related documents

PRD, architecture overview, domain model, ERD, RBAC, API, AI, payments, threat model, implementation roadmap.
