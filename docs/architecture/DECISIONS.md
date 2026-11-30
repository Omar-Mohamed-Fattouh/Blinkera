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

## Conflict resolutions (summary)

1. **NestJS vs modular monolith:** Target NestJS API; migrate domains incrementally; preserve working Next handlers until replaced.  
2. **Prisma vs Drizzle:** Keep Drizzle to protect migrations, Better Auth adapter, and PGlite tests.  
3. **Tailwind now vs later:** Introduce with new UI package; migrate screens gradually.  
4. **Rich roles vs owner/admin/member:** Expand via org kind + role families; don’t break existing memberships.  
5. **Directive project statuses vs current four:** Add marketplace aggregates rather than overloading workspace project status.
