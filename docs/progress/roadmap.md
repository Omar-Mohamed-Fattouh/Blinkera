# Blinkera implementation roadmap

**Superseded as primary tracker by** [PROJECT_STATUS.md](./PROJECT_STATUS.md), [NEXT_TASKS.md](./NEXT_TASKS.md), and [IMPLEMENTATION_LOG.md](./IMPLEMENTATION_LOG.md) after the 2026-11-30 managed-brokerage directive. This file retains historical Cycle 0–4 notes.

A phase is not complete because files or screens exist; its acceptance criteria must be implemented and verified.

## Baseline inspection

- The existing repository is a single Next.js 14 application, not the requested pnpm monorepo.
- The initial request-review form runs deterministic code in the browser; it does not persist requests and does not call an AI provider.
- PostgreSQL, migrations, Redis, worker, authentication, tenant authorization, supplier data, and offer workflows are absent.
- Existing baseline checks previously observed: 2 Vitest tests passed and `next build` passed before the current cycle. These results do not establish production readiness.
- Runtime tooling observed: Node.js 24.15.0, npm 11.0.0, pnpm 10.26.2. Docker is unavailable in this environment.

## Phase status

| Phase | Status | Acceptance summary |
|---|---|---|
| 0. Repository and engineering foundation | Complete (local gates) | Monorepo apps/packages, lockfile, project instructions/docs, lint/type/test/build gates, and CI are present. Local checks pass; CI itself has not been observed running. |
| 1. Infrastructure and core architecture | In progress | Web, domain, contracts, config, database, and worker packages are wired. Drizzle schema matches its migration; BullMQ category sync and CI smoke coverage exist. Docker is unavailable locally, so Compose and live PostgreSQL/Redis worker smoke behavior remain unverified. |
| 2. Authentication and multi-tenancy | In progress | Better Auth email/password accounts, verification and password reset through a local outbox, organizations, memberships, and server-checked tenant isolation are implemented. A real email provider, platform administration, and live Compose verification remain. |
| 3. Business core | In progress | Shared lifecycle/category rules, private request drafts, organization projects, and provider profiles are implemented. Approval, publication, offers, and matching remain. |
| 4. AI engine | Not started | Provider-backed AI, versioned prompts, isolated context, validated outputs, evaluations and usage tracking. |
| 5. Marketplace experience | Not started | Publication, deterministic eligibility, offer submission/comparison, conversations and notifications. |
| 6. Execution and administration | Not started | Milestones, moderation, audit, analytics and operational monitoring. |
| 7. Production hardening | Not started | Security, performance, accessibility, backups, deployment and end-to-end verification. |

## Implementation cycles

### Cycle 0 — Honest baseline and prompt capture

- Saved the supplied 904-line master directive without changing its content.
- Added repository instructions, architecture notes, this roadmap, and a reusable continuation prompt.
- Verification: attachment copy measured 27,386 bytes / 904 lines. No application behavior changed in this cycle.
- At the end of that cycle, the static mock still lacked persistence and infrastructure; Cycle 1 replaced it with a persisted draft slice. Authentication and user-level authorization remain unimplemented.

### Cycle 1 — Monochrome UI and persisted request-draft slice

- Replaced the colorful static mock with a responsive black-and-white intake and review flow. The UI explicitly says that AI and provider discovery are not connected.
- Added validated draft creation and listing through `POST`/`GET /api/requests/drafts`. Drafts are unpublished and scoped to a 30-day, random, HTTP-only browser token; only a hash is stored. Creation is capped at 20 per session per 10 minutes.
- Added normalized PostgreSQL tables for categories, draft sessions, request drafts, capabilities, and lifecycle events, with foreign keys, checks, and indexes.
- Generated `drizzle/0000_naive_post.sql`; category seeding is deterministic and repeatable.
- Added local PostgreSQL/Redis Compose configuration, environment URL validation, structured error logs, pnpm lock/workspace configuration, and a GitHub Actions workflow.
- Updated patched framework/dependency versions and applied pnpm overrides for the remaining vulnerable transitive packages.
- Verification: `pnpm run check` passed (lint, TypeScript, 9 tests, production build); `pnpm audit --audit-level=moderate` reported no known vulnerabilities; `pnpm install --frozen-lockfile` passed; `pnpm run db:generate` reported no schema drift.
- Browser smoke check: the production page rendered in the black-and-white theme; request preview worked at 390px with no horizontal overflow. The saved-drafts API returned the expected 503 because no database URL/service is available in this environment.
- Limitations: Docker is not installed here, so Compose startup, live PostgreSQL migration/seed, Redis health, and the CI workflow were not run locally. Anonymous browser sessions are not authentication and are not an acceptable production tenant boundary.

### Cycle 2 — Workspace boundaries and category worker

- Moved the app to `apps/web` and split shared rules, API contracts, runtime environment parsing, database schema/migrations, and the BullMQ worker into workspace packages with explicit dependencies.
- Preserved the existing draft API and UI behavior while updating them to consume shared packages. Centralized request lifecycle status values so API validation and the database constraint stay aligned.
- Added idempotent category-catalog synchronization, a worker startup sync, a daily scheduler, retries/retention, graceful shutdown, and a Redis/PostgreSQL worker smoke command; CI now provisions Redis and executes that smoke command.
- Added tests for catalog sync and Redis URL parsing. Verified: `pnpm run check` (lint, TypeScript including tests, 12 tests, production build), `pnpm run db:generate` (no schema changes), and `pnpm audit --audit-level=moderate` (no known vulnerabilities).
- Not verified locally: `pnpm run worker:smoke`, Compose startup, live PostgreSQL migration/seed, and CI execution because Docker/Redis/PostgreSQL services are unavailable in this environment. CI configuration includes a service-backed smoke test but has not itself been observed running.

### Cycle 3 — Accounts, organizations, and tenant-scoped drafts

- Added Better Auth 1.7.18 with the Drizzle adapter, email/password accounts, required email verification, password reset, and the organization plugin. Passwords are at least 12 characters. Organization deletion stays disabled until a reviewed deletion workflow exists.
- Account messages are written to `email_messages` only when `EMAIL_DELIVERY=outbox` and the process is not production. The development outbox is a local secret store, not an email provider. Production rejects the sample auth secret and outbox delivery.
- Organization roles are `owner`, `admin`, and `member`. Request and membership permissions are decided in the domain package. Draft reads, draft writes, and member lists for an organization require a membership row for the authenticated user; the organization id comes from the server session.
- Signed-in draft creation uses that active organization. Anonymous browser drafts remain available only when no authenticated session is present, and only when auth is not misconfigured. A signed-in user without a verified email or active organization cannot fall back to a browser draft.
- Verification: `pnpm run lint`, `pnpm run typecheck`, and `pnpm test` passed (19 tests). `pnpm run build` passed. `pnpm audit --audit-level=moderate` reported no known vulnerabilities. `pnpm run db:generate` created `0001_flippant_millenium_guard.sql`. Browser checks confirmed the intake, sign-in, registration, and unconfigured-account states, including no horizontal overflow at 390px. `/dev/email` returned 404 without the local outbox flag. Docker is still not installed, so Compose, live PostgreSQL/Redis, signup against a real database, and the worker smoke command were not run.

### Cycle 4 — Organization projects and provider profiles

- Added private organization projects with statuses `draft`, `active`, `completed`, and `cancelled`. Completed and cancelled projects do not transition further. Creating or updating a project does not publish it.
- Members can create, read, and update projects in the active organization. A request draft can be attached only when it is unpublished and owned by that same organization. The membership check, ownership check, and update run before any other organization's data is returned.
- Added one provider profile per organization. Owners and admins save it and move it between `draft` and `listed`. Members can read it. The directory lists only `listed` profiles and returns the organization name, slug, summary, service area, categories, and capabilities. It does not return member emails or the user who updated the profile.
- A listed profile is visible to a signed-in verified user. The interface states that listing is not verification, matching, or an offer.
- Verification: `pnpm run lint`, `pnpm run typecheck`, and `pnpm test` passed (25 tests). `pnpm run build` passed after the final copy and navigation changes. `pnpm audit --audit-level=moderate` reported no known vulnerabilities. `pnpm run db:generate` created `0002_organization_projects.sql` and a later run reported no schema drift. Browser checks covered `/projects`, `/projects/new`, `/provider`, `/providers`, `/account`, `/login`, and the intake preview. With no authentication environment, the new pages say account access is not configured. The intake preview still produces an unpublished draft, and the draft list reports that the database is unavailable. At 390px, `/provider` and the intake page had no horizontal overflow. Docker is still not installed, so Compose, live PostgreSQL/Redis, creating a project against a real database, and the worker smoke command were not run.

## Next acceptance target

Run the checked-in PostgreSQL/Redis smoke workflow in a Docker-enabled environment. Integrate a real email transport before any shared deployment. The next product slice is request publication and provider offers, still without claiming AI matching.
