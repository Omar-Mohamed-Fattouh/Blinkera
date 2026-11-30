# Detailed implementation roadmap

Aligned to the master directive phases. Status mirrors [PROJECT_STATUS.md](./PROJECT_STATUS.md).

| Phase | Objective | Exit criteria | Status |
|---|---|---|---|
| 0 | Repository inspection | Inspection report published; conflicts listed | Complete |
| 1 | Product & architecture foundation | PRD, system design, architecture, domain, ERD, RBAC, API/AI/payments/threat docs, ADRs, roadmap | Complete |
| 2 | Monorepo & infrastructure | NestJS API boots with config, OpenAPI, auth guard boundary; worker plan; Compose documented; gates green | In progress |
| 3 | Identity & multi-tenancy | Org kinds, expanded roles, invitation/authz tests; Nest session auth used by protected routes | Not started |
| 4 | Customer & provider management | Distinct registration, profiles, verification workflow, capabilities/service areas | Not started |
| 5 | Project management | Rich submission fields, attachments boundary, clarifications, expanded lifecycle (still gated publish) | Not started |
| 6 | AI engine | Prompt registry, real provider calls, validated analysis, evaluation harness | Not started |
| 7 | Opportunities & distribution | Opportunity aggregate, publish authz, matching, invitations | Not started |
| 8 | Proposals | Submit/revise/withdraw, history, validation | Not started |
| 9 | Evaluation & human review | Deterministic weights, AI notes, shortlist with audit reasons | Not started |
| 10 | Commercial & payments | Fee policies, ledger, Mode A/B adapters, webhook idempotency (sandbox) | Not started |
| 11 | Recommendations & execution | Customer decision, milestones, documents, completion | Not started |
| 12 | Admin & analytics | Internal console modules, real DB metrics, prompt/fee admin | Not started |
| 13 | Production hardening | Security review, load/a11y, backups, deployment evidence | Not started |

## Phase 2 breakdown (current)

1. NestJS health scaffold — done  
2. API env validation + Better Auth session guard + `/v1/me` — this cycle  
3. OpenAPI skeleton — this cycle  
4. Worker Nest entry plan / optional scaffold — next  
5. `packages/ui` Tailwind skeleton — next  
6. Docker Compose live smoke — blocked without Docker  

## Rules

- No phase marked complete without tests/builds/evidence in IMPLEMENTATION_LOG.  
- No UI marketing pages before the related API/domain slice exists.  
- External credentials → implement boundary + document blocker.
