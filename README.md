# Blinkera

Blinkera is a multi-category business sourcing marketplace. This repository is under active implementation; it is **not production-ready**.

Progress trackers: [PROJECT_STATUS](docs/progress/PROJECT_STATUS.md) · [NEXT_TASKS](docs/progress/NEXT_TASKS.md) · [Architecture](docs/architecture/ARCHITECTURE_OVERVIEW.md)

## What works today

- NestJS API scaffold (`apps/api`) with a verified `/health` endpoint (business modules not migrated yet).
- Monochrome, responsive request-intake interface.
- Validated, unpublished request drafts across 18 business categories.
- Email and password accounts, email verification, password reset, organizations, and membership roles through Better Auth.
- Organization-scoped drafts for a verified session. Visitors who are not signed in can still keep a temporary browser draft.
- Private organization projects, with optional attachment of an unpublished draft from the same organization.
- Provider profiles that an owner or admin can list. The directory is not verification, matching, or an offer.
- PostgreSQL schema and versioned Drizzle migrations for categories, accounts, organizations, drafts, projects, provider profiles, and request history.
- Seeded category catalogue and a PostgreSQL-backed draft list.
- PostgreSQL migration integration tests run against PGlite.

The current request flow does not use an AI model, match or verify providers, or publish requests. A listed provider profile is only a directory entry. Account email is stored in a local development outbox until an email provider is connected. Avoid entering sensitive or confidential information. The application is not production-ready.

## Requirements

- Node.js 24+
- pnpm 10.26+
- Docker Compose (for local PostgreSQL and Redis)

Docker was unavailable in the implementation environment. The database migration is tested using PGlite; starting the Compose services must still be verified on a machine with Docker.

## Local development

```powershell
Copy-Item .env.example .env
pnpm install
docker compose up -d
pnpm run db:migrate
pnpm run db:seed
pnpm run dev
```

Open `http://localhost:3000`. The sample database password is for local development only. Replace it and use managed secrets before any shared deployment.

When the schema changes, generate a migration with `pnpm run db:generate`, review the generated SQL, and commit the migration. Apply it locally with `pnpm run db:migrate`.

## Quality checks

```powershell
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build
```

`pnpm run check` runs those four checks in sequence. Database integration tests apply the checked-in migrations to an embedded PostgreSQL engine and exercise account isolation. CI also starts PostgreSQL and applies the migration and deterministic category seed. Redis, Docker Compose, and a real email provider still require a live environment.

Copy `.env.example` before using accounts. `EMAIL_DELIVERY=outbox` stores verification and reset links locally. Open `/dev/email` only in local development; it is not available in production.

## Engineering documents

- [Master engineering directive](docs/prompts/blinkera-master-engineering-directive.md)
- [Continue-project prompt](.github/prompts/continue-project.prompt.md)
- [Architecture overview](docs/architecture/overview.md)
- [Database schema and setup](docs/engineering/database.md)
- [Security status](docs/engineering/security.md)
- [Implementation roadmap and progress](docs/progress/roadmap.md)
