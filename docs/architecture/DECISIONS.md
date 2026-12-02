# Architecture decisions index

| ID | Title | Status |
|---|---|---|
| [0002](./adr/0002-authentication-and-tenancy.md) | Better Auth + org tenancy + email outbox modes | Accepted |
| [0003](./adr/0003-projects-and-provider-profiles.md) | Private projects + listed provider profiles | Accepted |
| [0004](./adr/0004-application-topology.md) | Next.js web + NestJS API + worker target topology | Accepted |
| [0005](./adr/0005-persistence-orm.md) | Retain Drizzle (defer Prisma) | Accepted |
| [0006](./adr/0006-design-system.md) | Tailwind/shadcn incremental adoption | Accepted |
| [0007](./adr/0007-identity-and-rbac-expansion.md) | Better Auth retained; expand RBAC + org kinds | Accepted |
| [0008](./adr/0008-project-opportunity-separation.md) | Project ≠ opportunity ≠ proposal | Accepted |
| [0009](./adr/0009-multi-requirement-opportunities.md) | Many requirements/opportunities per business project | Accepted |
| [0010](./adr/0010-nest-api-readiness.md) | Nest stays private until domain migration; honest `/health` | Accepted |
| [0011](./adr/0011-provider-ecosystem-2.md) | Provider Ecosystem 2.0 foundations (types, verification, taxonomy parents) | Accepted |
| [0012](./adr/0012-ai-intelligence-engine-2.md) | AI Intelligence Engine 2.0 (orchestrator, discovery→blueprint first slice) | Accepted |

## Conflict resolutions (summary)

1. **NestJS vs modular monolith:** Target NestJS API; migrate domains incrementally; preserve working Next handlers until replaced.  
2. **Prisma vs Drizzle:** Keep Drizzle to protect migrations, Better Auth adapter, and PGlite tests.  
3. **Tailwind now vs later:** Introduce with new UI package; migrate screens gradually.  
4. **Rich roles vs owner/admin/member:** Expand via org kind + role families; don’t break existing memberships.  
5. **Directive project statuses vs current four:** Add marketplace aggregates rather than overloading workspace project status.
