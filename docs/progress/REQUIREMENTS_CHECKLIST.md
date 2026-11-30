# Requirements checklist (master directive)

Legend: `done` = implemented + verified · `partial` = slice exists · `todo` = not started · `blocked` = external dependency

| ID | Requirement | Status |
|---|---|---|
| P0 | Repository inspection report | done |
| P1 | PRD / architecture / domain / ERD / RBAC / API / AI / payments / threat / ADRs / roadmap | done (this cycle) |
| I1 | pnpm monorepo | partial (web+api+packages; worker app cutover pending) |
| I2 | Next.js app | partial |
| I3 | NestJS API | partial (health scaffold only) |
| I4 | Worker application | partial (package worker only) |
| I5 | PostgreSQL + migrations | partial (Drizzle) |
| I6 | Redis + BullMQ | partial |
| I7 | Docker Compose | partial (file exists; Docker blocked locally) |
| I8 | CI pipeline | partial (config exists; not observed locally) |
| A1 | Customer registration | partial |
| A2 | Provider registration distinct flow | todo |
| A3 | Email verification | partial (outbox only) |
| A4 | Org membership + invitations | partial |
| A5 | Fine-grained RBAC | partial |
| A6 | Platform admin roles | todo |
| C1 | Customer profiles | todo |
| C2 | Provider profiles | partial (listed/draft) |
| C3 | Provider verification | todo |
| J1 | Project create/submit | partial (private workspace) |
| J2 | Attachments / S3 | todo |
| J3 | Requirements + clarifications | partial (drafts) |
| J4 | Full project status machine | todo |
| AI1 | Prompt registry + real model calls | partial (adapter boundary + prompt version; no live model yet) |
| AI2 | Project analysis + approval | partial (deterministic via AI package; customer approval exists) |
| AI3 | Proposal evaluation | partial (deterministic only; not live AI) |
| O1 | Opportunity prep/publish | todo |
| O2 | Matching + invitations | todo |
| R1 | Proposals + revisions | todo |
| R2 | Deterministic scoring | partial (deterministic_dev scoring + persistence) |
| R3 | Human shortlist | partial (ops shortlist + reason; no auto-award) |
| R4 | Customer recommendations | partial (shortlisted comparison; no accept/award) |
| N2 | Negotiation threads | partial (platform-moderated; customer/provider post pending) |
| N3 | Agreement records | partial (draft/record + disclosure; no e-sign) |
| $1 | Fee policies + commission calc | partial (policies + calc; category-aware selection) |
| $2 | Payment adapter + webhooks | todo |
| $3 | Ledger + reconciliation | partial (immutable ledger entries; no reconciliation UI yet) |
| X1 | Milestones / disputes / reviews | todo |
| N1 | Notifications / conversations | todo |
| U1 | Public marketing site | todo |
| U2 | Customer dashboard complete | todo |
| U3 | Provider dashboard complete | todo |
| U4 | Admin console | todo |
| U5 | Tailwind/shadcn system | todo |
| Q1 | Playwright E2E critical journeys | todo |
| H1 | Production hardening evidence | todo |

Update this file whenever status changes; never mark `done` without verification notes in IMPLEMENTATION_LOG.
