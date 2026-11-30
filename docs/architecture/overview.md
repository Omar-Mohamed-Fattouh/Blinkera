# Architecture overview

**Canonical docs (2026-11-30):** [ARCHITECTURE_OVERVIEW.md](./ARCHITECTURE_OVERVIEW.md), [DECISIONS.md](./DECISIONS.md), [DOMAIN_MODEL.md](./DOMAIN_MODEL.md), [ERD.md](./ERD.md).

## Intended shape

Blinkera targets Next.js web + NestJS API + worker (ADR 0004) for a managed B2B brokerage marketplace. The product boundary separates UI, domain rules, persistence, authentication, AI, and commercial modules.

The [master engineering directive](../prompts/blinkera-master-engineering-directive.md) is the product authority. Stack deviations are in ADRs 0004–0008.

## Current implementation (2026-11-05)

- The pnpm workspace separates the Next.js App Router app (`apps/web`) from shared domain rules, contracts, environment configuration, PostgreSQL persistence, and a BullMQ worker (`packages/*`).
- The black-and-white request intake validates objectives and uses PostgreSQL to save and list private, unpublished request drafts.
- Drizzle owns the relational schema, migration history, and repeatable category synchronization. The worker applies the shared category catalog at startup and on a daily BullMQ schedule.
- The public draft API derives anonymous ownership from an opaque server-issued cookie. It does not accept a session, user, or organization identifier from the client.
- When authentication is configured, a verified session with an active organization owns new drafts. Membership is loaded from the database and checked before a draft is read or written.
- Better Auth stores users, sessions, credential accounts, verification records, organizations, members, and invitations. Email verification and password reset links are stored in a development outbox until an email provider is integrated.
- PostgreSQL integration tests apply every checked-in migration with PGlite, including the authentication tables and cross-organization draft checks.
- Organization projects group private work. A project can attach an unpublished request draft from the same organization. Neither action publishes the request.
- An organization can keep one provider profile. Owners and admins save it and choose whether it is listed. The directory shows listed profiles to signed-in verified users and does not treat a listing as verification, a match, or an offer.
- CI provisions PostgreSQL and Redis and includes a worker smoke test. Local checks for this cycle verified lint, TypeScript, 25 tests, and a production web build. The external-service worker smoke test has not been run in this environment.
- Docker is unavailable in this environment, so local Compose and live PostgreSQL/Redis behavior remain unverified.
- Offers and AI provider integration are not wired.
- The current workflow must not be presented as a complete marketplace, a real AI result, delivered email, or production-ready.

## Decisions

1. Implement in vertical slices, not by generating every route up front. A slice is complete only when its server behavior, validation, persistence/authorization where required, tests, and UI are connected.
2. PostgreSQL is the target relational store. Local infrastructure must be reproducible and migrations must be verifiable.
3. AI is an optional service boundary. Deterministic behavior must be labeled honestly, and no generated requirement can be published without user approval.
4. Anonymous draft ownership remains an expiring browser token for visitors who are not signed in. It is not user authentication. Signed-in drafts belong to the active organization resolved from the session.
5. Docker Compose provides local PostgreSQL and Redis services. PostgreSQL backs accounts, organizations, and request drafts; Redis is consumed by the category-catalog worker.
6. Better Auth is the account and organization system. Blinkera permission checks stay in the domain package so marketplace rules are not embedded in React components. The development email outbox is an explicit delivery boundary, not a claim that mail was sent.
7. Projects stay private to the active organization. A listed provider profile is a directory entry, recorded in [ADR 0003](adr/0003-projects-and-provider-profiles.md).

## Pending

A production email transport, live Compose verification, request publication, offers, AI integration, execution, and production hardening remain tracked in the [roadmap](../progress/roadmap.md). The account and organization decision is recorded in [ADR 0002](adr/0002-authentication-and-tenancy.md).
