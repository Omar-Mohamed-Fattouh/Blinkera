# Phase 0 — Repository inspection report

**Date:** 2026-11-30  
**Environment:** Windows 10, Node.js v24.15.0, pnpm 10.26.2, Docker not installed  
**Scope:** Full workspace inspection before adopting the managed B2B brokerage master directive

## 1. Workspace shape

| Area | Observation |
|---|---|
| Package manager | pnpm workspaces (`apps/*`, `packages/*`), lockfile present |
| Applications | `apps/web` only (Next.js 16.4.5 App Router, React 19) |
| Packages | `auth`, `config`, `contracts`, `database`, `domain`, `worker` |
| Missing vs new directive | `apps/api` (NestJS), dedicated NestJS worker app, `packages/ai`, `packages/payments`, `packages/notifications`, `packages/storage`, `packages/ui` |
| ORM | Drizzle ORM 0.45 + postgres.js; migrations `0000`–`0002` |
| Auth | Better Auth 1.7.18 with organization plugin |
| Queue | BullMQ category-catalog worker in `packages/worker` |
| UI system | Hand-written monochrome CSS; no Tailwind/shadcn yet |
| Tests | Vitest + PGlite; 7 files / last verified 25 tests |
| CI | GitHub Actions with Postgres 18 + Redis 8; not observed running locally |

## 2. Implemented product slices (verified in prior cycles)

1. Deterministic request-intake UI with unpublished draft persistence.
2. Anonymous draft sessions (cookie hash) and organization-scoped drafts.
3. Accounts: register, verify (outbox), sign-in, password reset, organizations, invitations.
4. Domain RBAC for org roles `owner` / `admin` / `member`.
5. Private organization projects with limited status machine.
6. Provider profiles (`draft` / `listed`) and signed-in directory listing.
7. Category catalog sync via worker + seed.

## 3. Explicitly not implemented

- NestJS API and OpenAPI surface
- Platform / internal administration console
- Customer vs provider organization typing and fine-grained marketplace roles
- Opportunity publication, invitations, matching
- Proposals, revisions, scoring, human shortlist
- AI analysis / evaluation (real provider integration)
- Agreements, commissions, payments, Paymob adapter
- Documents / S3 storage
- Conversations, notifications, disputes, reviews
- Playwright E2E suite
- Production email transport
- Tailwind / shadcn design system

## 4. Schema inventory (current)

Auth: `user`, `session`, `account`, `verification`, `organization`, `member`, `invitation`, `email_messages`  
Catalog: `categories`  
Workspace: `projects`, `project_events`, `provider_profiles`, `provider_profile_categories`, `provider_profile_capabilities`  
Intake: `draft_sessions`, `request_drafts`, `request_draft_capabilities`, `request_draft_events`

No tables for opportunities, proposals, payments, AI runs, milestones, audit admin actions, or documents.

## 5. Conflicts with the new master directive

| Directive expectation | Current repository | Decision reference |
|---|---|---|
| NestJS owns business-critical API | Next.js route handlers + server actions | ADR 0004 |
| Prisma ORM | Drizzle + working migrations/auth adapter | ADR 0005 |
| Tailwind + shadcn/ui | Monochrome CSS | ADR 0006 |
| Rich customer/provider/platform roles | Org owner/admin/member only | ADR 0007 |
| Project → opportunity → proposal workflow | Private projects + drafts only | ADR 0008 |
| Payment / commission subsystem | Absent | Payment architecture doc |
| Real AI orchestration | Deterministic rules labeled non-AI | AI architecture doc |

## 6. Preservation rules

- Do not delete working auth, draft, project, or provider slices without a migration path.
- Do not claim NestJS, Prisma, AI, or payments complete until implemented and verified.
- Docker Compose exists but is unverified here; document that blocker honestly.
- Local `.env` under `apps/web` (gitignored) and a developer Postgres on port 5433 may exist on this machine; they are not production credentials.

## 7. Quality gate snapshot (from Cycle 4; re-verify after Phase 2 changes)

Last documented passing gates: lint, typecheck, 25 tests, production web build, moderate audit clean, no Drizzle schema drift. Docker / live Compose / worker smoke remain unverified in this environment.

## 8. Immediate next work after this report

1. Publish Phase 1 architecture deliverables and ADRs (this cycle).
2. Align progress files to the new phase numbering.
3. Begin Phase 2 by scaffolding `apps/api` (NestJS) beside the existing web app without breaking verified web behavior.
