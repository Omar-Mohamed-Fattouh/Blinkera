# Blinkera security and privacy audit

27 December 2026. This report follows the baseline in [QUALITY_AUDIT_BASELINE.md](QUALITY_AUDIT_BASELINE.md). The review covered the Next.js frontend, server actions and route handlers, the NestJS API, shared authentication, database and domain logic, AI services, and workers. Testing used local development data, isolated in-memory databases, and mocked payment providers. Production infrastructure and production data were not inspected or changed.

Blinkera continues to collect only its own platform service fees. The buyer's project budget is separate, and Blinkera does not collect, hold, or transfer buyer-to-provider project payments.

## Finding status

| ID | Initial priority | Status | Result |
|---|---|---|---|
| F01 | P1 | Fixed | Removed the unused server actions `loadDiscoveryDocuments` and `loadAiMemory`, which returned data without authenticating the caller. |
| F02 | P1 | Fixed | Approval, activation, completion, and opportunity publishing require a verified buyer service fee, preserving existing legacy-project rules. Generic approval now goes through analysis approval. |
| F03 | P1 | Fixed for current access | Proposal drafts are isolated by provider organization. Legacy shared drafts are hidden. Draft generation uses only budgets the buyer disclosed. Legacy records remain stored. |
| F04 | P1 | Fixed | Stripe webhook events and payment changes commit together. Failed events can be retried, and concurrent deliveries receive HTTP 503. |
| F05 | P1 | Fixed | Payment, invoice, and project updates use transactions, locks, and conditional writes. Verified payments are protected from stale failure events. |
| F06 | P1 | Fixed at application level | Payment creation is serialized, open payments are reused, superseded Stripe payments are canceled or expired, and Stripe writes use idempotency keys. No unique database index was added. |
| F07 | P1 | Fixed | Database-backed authentication limits cover both server actions and HTTP authentication requests. |
| F08 | P1 | Fixed for new records | Production email records now store redacted content. The local development outbox retains full messages. |
| F09 | P2 | Fixed | Buyer AI assistance checks current membership before and after generation. Removing a member clears the organization from affected sessions. |
| F10 | P2 | Fixed | Fulfillment verifies the Stripe object, amount, currency, mode, and invoice state. Mismatches are recorded for reconciliation. |
| F11 | P2 | Fixed | Signed refund and dispute events update payments and entitlements. Partial refunds retain access; full refunds and active disputes remove it; won disputes restore it. |
| F12 | P2 | Fixed | Sandbox payment creation and sandbox refund approval are disabled in production. Sandbox operations apply only to sandbox payments, with validated amounts and locked transactions. |
| F13 | P2 | Open | Direct Better Auth organization endpoints do not enforce every application-specific role rule. A unified policy should be added through organization hooks. |
| F14 | P2 | Partially fixed | The realtime stream rechecks the session and membership every 15 seconds and closes when access changes or verification fails. Presence is still broadcast to all authenticated users, platform members still receive organization-wide conversation metadata, and delivery remains in-process. |
| F15 | P2 | Fixed | Uploads are authorized and validated before storage. Request sizes are bounded, storage keys are unique, and failed uploads are reported and cleaned up. |
| F16 | P2 | Fixed | Attachment and avatar content is checked, responses include protective headers, and missing attachments return an error. There is no malware scanning. |
| F17 | P2 | Open | Conversation attachments, discovery documents, and avatars use local filesystem storage. Multi-instance or serverless deployment needs private durable object storage. |
| F18 | P2 | Partially fixed | Frontend and API send `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and production HSTS. The frontend also sends `Permissions-Policy` and a CSP restricting framing, objects, and base URLs. A full script-source CSP was not introduced because it requires compatibility testing with Next.js, Google sign-in, and Stripe. |
| F19 | P2 | Fixed for frontend APIs | The frontend proxy rejects cross-site API mutations. Signed payment webhooks and Better Auth routes, which enforce their own checks, are exempt. |
| F20 | P2 | Partially fixed | Authentication limits are shared through the database. Several discovery and AI limits remain per process or absent. |
| F21 | P2 | Partially fixed | Fifteen marketplace API GET requests have 10-second timeouts, and Python NLP analysis has a 30-second timeout. Some email, embedding, AI response-body, and database operations still lack complete deadlines. |
| F22 | P2 | Fixed | Project creation falls back to a direct database write only when the API is disabled or the connection was never established. If the API may already have created the project, the user is asked to check their projects. |
| F23 | P2 | Open | AI background runs need atomic claiming and lease-based recovery after worker crashes. |
| F24 | P2 | Fixed | Frontend and backend error logs redact database query parameters and credentials. |
| F25 | P2 | Partially fixed | Optional privacy-aware Web Vitals collection was added. End-to-end correlation IDs, alerting, and a separate readiness endpoint remain outstanding. |
| F26 | P2 | Open | The Python NLP service has no service-to-service authentication. Keep it on a private network and protect analysis and retraining endpoints. |
| F27 | P2 | Open | Production configuration still permits Mailtrap sandbox delivery and HTTP authentication URLs. |
| F28 | P3 | Open | Provider subscription periods start when the invoice is created rather than when payment succeeds. |
| F29 | P3 | Fixed | Pricing-rule versioning is transactional and locked by pricing code. |
| F30 | P3 | Fixed | Money conversion uses bigint arithmetic and rejects out-of-range amounts. |
| F31 | P3 | Fixed | AI feedback redirects are restricted to known local paths. |
| F32 | P3 | Fixed | The message assistant uses the shared AI layer and a versioned prompt, sends the Gemini key in a header, and separates instructions from conversation data. |
| F33 | P3 | Open | Invalid AI configuration can switch to labeled deterministic development mode. |
| F34 | P3 | Open | Support tickets need ownership validation for linked entities and a transaction covering ticket creation. |
| F35 | P3 | Open | Historical messages can still grant avatar access to a former organization member. |
| F36 | P3 | Open | Retrying organization creation can change an existing customer organization into a provider organization. |
| F37 | P3 | Open | Registration reveals whether an account exists, and some reset flows repeat email addresses or tokens in URLs. |
| F38 | P3 | Open | NestJS Swagger documentation and detailed health information remain public unless restricted by deployment configuration. |
| F39 | P3 | Open | Provider file encryption falls back to a key derived from the authentication secret. This was observed locally: the audit server's temporary authentication secret prevented decryption of existing provider data. |
| F40 | P3 | Open | Some privileged changes lack transactional audit records. |
| F41 | P3 | Fixed | Marking a conversation read inserts read receipts in bulk. |
| F42 | P3 | Fixed | Research is authorized before calling AI, query length is limited, source reliability is set by the server, and feedback requires access to its target. |

## Additional finding: platform-owner seed script

The initial route review identified a hard-coded local platform-owner password in `database/scripts/seed-platform-owner.ts`. The script now requires an explicit owner email and a different password when running in production or against a non-local database. It no longer prints passwords. Local development seeding and development-only login prefilling remain available. The script can still reset an existing owner's password when explicitly rerun. Any deployed account previously created with the documented local password must have its password rotated.

## Existing controls retained

- Better Auth sessions use HttpOnly, SameSite=Lax cookies, with Secure cookies on HTTPS. Passwords require 12–128 characters, email verification is required, and password reset revokes sessions.
- Database access uses Drizzle and parameterized queries. Server-side authorization checks membership, organization kind, and permissions.
- Stripe webhook signatures are verified against the raw request body. Server-side pricing and quote snapshots remain authoritative.
- AI inputs treat uploaded documents and user content as untrusted, and structured outputs are validated.
- Private pages and APIs send `noindex`. This controls indexing only; server authorization continues to protect the data.
- No new browser-agent API was exposed.

## Verification

New defensive tests are in `tests/defensive-security.integration.test.ts`, `tests/defensive-auth.integration.test.ts`, `tests/defensive-uploads.test.ts`, `tests/defensive-privacy.test.ts`, `tests/payment-security.integration.test.ts`, `tests/payment-money-bounds.test.ts`, `tests/seo-and-request-origin.test.ts`, `tests/connection-failure.test.ts`, and `tests/platform-owner-seed-policy.test.ts`. Final combined results are recorded in [FINAL_ENGINEERING_QUALITY_REPORT.md](FINAL_ENGINEERING_QUALITY_REPORT.md).

## Required follow-up

1. After taking an approved backup, redact existing production email records containing one-time codes and reset links, and remove or quarantine legacy shared proposal drafts. These data changes were not performed.
2. Configure a dedicated `BLINKERA_PROVIDER_ENCRYPTION_KEY` and migrate existing encrypted provider data before rotating the authentication secret.
3. Set `AUTH_TRUSTED_IP_HEADER` outside Vercel only to a header that the trusted proxy overwrites.
4. Subscribe the Stripe webhook to refund and dispute events.
5. Check for duplicate open buyer-fee invoices before adding a partial unique index.
6. Move attachments to private durable storage for multi-instance deployments.
7. Address the remaining open findings above, starting with P2 items.

No dependency was added for these changes. Dependency advisories are listed in the baseline report.
