# ADR 0002 — Authentication and organization tenancy

## Status

Accepted for the current implementation slice.

## Decision

Blinkera uses Better Auth with the PostgreSQL Drizzle adapter for users, sessions, credential accounts, email verification, password reset, organizations, members, and invitations.

Marketplace permissions are mapped in `@blinkera/domain` from the stored organization role. Server code loads the membership for the session user and the session's active organization before it reads or writes organization drafts. The draft API does not accept a user id or organization id from the client.

Email delivery is an explicit mode. `outbox` stores verification, reset, and invitation links in PostgreSQL for local development and is rejected in production. `unconfigured` fails the account action instead of pretending a message was sent. No SMTP provider is included in this slice.

Anonymous browser drafts remain for visitors who are not signed in. A verified session without an active organization does not fall back to that browser draft.

Organization deletion is disabled until a reviewed deletion workflow exists.

## Consequences

- Account pages and the draft API require the auth environment variables before they can use a session.
- The development outbox contains secrets. It is limited to non-production and an explicit flag.
- Better Auth's rate limit is per process. A shared deployment still needs a distributed limit.
- Tenant isolation is application-enforced. PostgreSQL row-level security is not enabled.
- The visual system stays the existing monochrome CSS so account screens match the intake flow. Tailwind and shadcn remain a later design-system migration rather than a second style system in this slice.
