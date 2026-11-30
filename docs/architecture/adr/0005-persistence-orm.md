# ADR 0005 — Persistence ORM (Drizzle retained)

## Status

Accepted (2026-11-30)

## Context

The directive names Prisma. The repository already has Drizzle schema, three versioned SQL migrations, Better Auth’s Drizzle adapter, and PGlite integration tests that apply those migrations.

## Decision

**Retain Drizzle ORM** as Blinkera’s PostgreSQL access layer for NestJS and Next.js.

Prisma is deferred. A future Prisma adoption would require a formal migration plan, Better Auth adapter replacement or dual-write period, and re-verification of all integration tests—none of which is justified while Drizzle already satisfies relational modeling, migrations, transactions, and indexes.

NestJS modules import `@blinkera/database` (or thin repositories wrapping it). New entities continue as Drizzle tables with generated SQL migrations.

## Consequences

- Documentation that says “Prisma” in the directive maps to “PostgreSQL via Drizzle” in this repository.
- ERD and domain docs describe relational tables, not Prisma models.
- Revisit only if NestJS tooling or hiring constraints make Prisma mandatory.
