# ADR 0007 — Identity and RBAC expansion

## Status

Accepted (2026-11-30)

## Context

Better Auth already provides users, sessions, organizations, members (`owner`/`admin`/`member`), and invitations. The directive requires customer, provider, and internal Blinkera role families with resource-level authorization.

## Decision

1. **Keep Better Auth** as the identity and session system for web and API.
2. NestJS authenticates by validating the Better Auth session (shared `@blinkera/auth` helpers / cookie inspection). Do not invent a second password store.
3. Add `organization.kind`: `customer` | `provider` | `platform` (platform orgs are Blinkera internal).
4. Expand membership roles per kind (see RBAC matrix). Map today’s `owner`/`admin`/`member` onto customer and provider orgs as the baseline; introduce specialized roles without breaking existing memberships.
5. Platform employees use `platform` organization membership or an explicit `platform_role` assignment—never a client-supplied role claim.
6. All authorization checks run on the server (NestJS guards / domain policy). Frontend role labels are display-only.

## Consequences

- Email verification and org invitation flows remain.
- Org deletion stays disabled until a reviewed workflow exists.
- Real SMTP remains a deployment blocker; outbox stays local-only.
