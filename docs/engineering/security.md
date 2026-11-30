# Security status

## Implemented in the current request-draft slice

- Server-side Zod validation rejects invalid categories, oversized fields, and unexpected properties.
- Request bodies have a documented content-length limit.
- Request capabilities are stored as related rows, not trusted as provider matches.
- Draft ownership comes from a 256-bit random token in an HTTP-only, SameSite=Lax cookie; only its SHA-256 hash is stored.
- Draft queries are scoped by the server-resolved session ID.
- Anonymous sessions expire after 30 days.
- The API rate-limits draft creation to 20 per session per 10 minutes.
- The database connection URL is validated as a PostgreSQL URL before opening a connection.
- Error responses do not disclose SQL or driver details; structured logs carry a request ID and error class.
- PostgreSQL is bound to loopback in the local Compose configuration; sample credentials are explicitly local-only.

## Accounts and organizations

- Better Auth provides registration, sign-in, sign-out, email verification, password reset, and organization membership. Sessions use its HTTP-only cookies. The sample `BETTER_AUTH_SECRET` is rejected when `NODE_ENV` is production.
- Email verification is required before sign-in completes and before an organization can be created. Password length is 12 to 128 characters. Password reset revokes existing sessions.
- Organization roles are owner, admin, and member. A database check rejects other role strings. Request drafts and member lists are allowed only after a membership lookup for the session user and the session's active organization.
- The browser cannot choose another organization by sending its id on the draft API. Setting the active organization goes through Better Auth, which checks membership.
- Invitation acceptance requires the signed-in user's verified email to match the invitation. Organization deletion is disabled.
- Account messages are stored in `email_messages` only for the local outbox. That table contains verification and reset links. `/dev/email` is available only outside production and only when `BLINKERA_DEV_EMAIL_OUTBOX=true`.
- Better Auth origin checks apply to its endpoints. Its rate limit is in-memory and therefore applies per process, not across a fleet.
- Anonymous draft cookies remain bearer capabilities for visitors who are not signed in. They are not user identity.

## Projects and provider profiles

- Project and provider-profile changes use the active organization from the server session. A submitted organization id is not accepted.
- Project reads, creates, status changes, and draft attachment require the matching project permission after a membership lookup. A project outside that organization is reported as missing.
- A draft is attached only when its organization matches the project and it is still unpublished. Repeating the attachment is harmless. A draft already attached to a different project is rejected.
- Members can read the active organization's provider profile. Only owners and admins can save it or change its directory status.
- The directory requires a verified session and returns listed profiles only. Responses omit member emails and the id of the user who updated the profile. Listing is not a verification decision.

## Not yet implemented

There is no production email provider, platform-admin console, distributed IP-based rate limiting, file upload security, AI provider, or production secret manager. Provider profiles are not provider verification. Do not deploy the application or enter sensitive business data before the remaining controls are implemented and reviewed.
