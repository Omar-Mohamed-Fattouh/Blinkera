# Architecture Review

## Target vs actual

| Concern | Target (ADRs / SYSTEM_DESIGN) | Actual |
|---|---|---|
| Web | Next.js | Next.js + next-intl — **matches** |
| API | NestJS domain modules | Nest health/me only — **gap** |
| Worker | Nest worker / BullMQ jobs | `packages/worker` category sync only — **narrow** |
| ORM | Drizzle retained | Drizzle — **matches** |
| Auth | Better Auth + org kinds | Better Auth + kinds — **matches** |
| Aggregates | project ≠ opportunity ≠ proposal | Enforced in schema/UI — **matches** |
| AI | Versioned prompts, validated outputs | Deterministic only — **gap** |

## What works architecturally

1. **Modular monolith packages** with correct dependency direction (UI → contracts/domain/database).  
2. **Aggregate separation** prevents overloading project status into marketplace distribution.  
3. **Authorization helpers** centralized — good seam for Nest migration.  
4. **Honest adapters** (`deterministic_dev`) prevent silent fake-AI.  
5. **Event tables** on projects/opportunities/proposals support auditability later.  
6. **i18n at routing layer** rather than string hacks.

## Weaknesses

1. **Two backends in policy, one in practice.** ADR 0004 says Nest; product runs on Next actions. Continuing feature velocity in Next without a migration plan increases rewrite cost.  
2. **Database package as service layer** is fine short-term; long-term domain services should sit behind a clear application API (Nest or explicit BFF modules).  
3. **Matching policy too thin** for a “managed brokerage” brand — category-only eligibility.  
4. **Proposal state machine ahead of application services** (shortlisted/accepted unused).  
5. **Worker underused** — analysis/publish could be async later; today synchronous request path only.  
6. **Documentation fan-out** (README, inventory, status, roadmaps) with uneven freshness.

## Microservices?

**Not recommended now.** A modular monolith (Next BFF **or** Nest API + web) is appropriate. Splitting services before Nest owns domains would multiply failure modes.

## Recommended architecture (preserve + evolve)

```
[Browser]
   │
   ▼
[Next.js UI + BFF] ── temporary home of actions
   │
   ▼
[Application services]  ← extract/migrate into Nest modules incrementally
   │
   ├── @blinkera/domain (pure)
   ├── @blinkera/contracts (Zod)
   └── @blinkera/database (Drizzle)
   │
   ▼
[Postgres]     [Redis/BullMQ for async]     [Email provider]     [AI provider adapter]
```

Migration rule (CONFIRMED as best practice for this repo): **preserve verified Next slices; migrate one aggregate at a time** (opportunities → proposals → projects), with contract tests.

## Preserve

- Drizzle, Better Auth, domain packages, aggregate model, decimal-safe money strings, platform org kind, i18n routing, PGlite tests, CI shape.

## Fix

- Nest vs Next execution gap (ADR progress notes).  
- Proposal evaluation application layer.  
- README/inventory drift.  
- Matching richness when product requires it.

## Rebuild

- Nothing foundational. Do not replace auth/ORM for fashion. Do not rebuild UI from scratch — extend shells.

## Scalability outlook

Adequate for early multi-tenant alpha on a single region Postgres. Horizontal web scaling needs sticky/distributed session awareness and distributed rate limits. AI/cost controls must exist before enabling OpenAI in production.
