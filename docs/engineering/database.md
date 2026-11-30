# Database and request drafts

## Local database

PostgreSQL is the source of truth. Copy `.env.example` to `.env`, start the Compose services, then run:

```powershell
pnpm run db:migrate
pnpm run db:seed
```

`db:seed` upserts the supported category catalogue and is safe to rerun. It does not create customer or provider accounts.

## Schema

The checked-in Drizzle schema and SQL migration currently define:

- `categories`: hierarchical, extensible category records.
- `draft_sessions`: opaque anonymous draft owners. Only a SHA-256 hash of the random browser token is stored.
- `request_drafts`: customer objective, context, budget, timeline, category, lifecycle status, and timestamps.
- `request_draft_capabilities`: normalized capability rows.
- `request_draft_events`: auditable draft lifecycle events. The actor is either the anonymous session or the authenticated user.
- Better Auth tables: `user`, `session`, `account`, `verification`, `organization`, `member`, and `invitation`.
- `email_messages`: local outbox rows for verification, password reset, and invitation links.
- `projects` and `project_events`: private organization projects and their create, status, and draft-attachment history.
- `provider_profiles`, `provider_profile_categories`, and `provider_profile_capabilities`: one profile per organization. `draft` profiles are hidden from the directory.

A draft has one owner. It is either an anonymous session or an organization plus the user who created it. An anonymous draft cannot reference a project. Foreign keys, unique constraints, lifecycle checks, role checks, and owner/category/event indexes enforce data integrity. Organization draft, project, and directory queries are capped at 50 records. Project and profile queries run only after the membership check, except the directory, which returns listed profiles and no member data.

## Migration workflow

1. Change the typed Drizzle schema.
2. Run `pnpm run db:generate`.
3. Review the SQL under `packages/database/drizzle/`; do not edit an applied migration to change deployed data.
4. Run `pnpm run db:migrate`.
5. Run `pnpm test` and `pnpm run build`.

The integration test suite applies every committed migration in PGlite. It verifies foreign keys, anonymous and organization ownership, audit events, role constraints, project transitions, same-organization draft attachment, and the exclusion of draft provider profiles from the directory. A real PostgreSQL service and Docker Compose still need a live-environment smoke test.

## Current limitation

Anonymous browser sessions remain available for visitors who are not signed in. They do not establish a verified identity. Organization drafts are the tenant boundary for authenticated users. Email delivery is still the local outbox, so verification links are not sent to a mailbox.
