# Security Audit

**Method:** Static review of authz paths, env templates, draft API, and documented controls. No penetration test. No secret values disclosed.

## Strengths (CONFIRMED)

1. Better Auth HTTP-only session cookies; production rejects sample secret pattern (security.md + auth package).
2. Email verification gate before org creation / org drafts.
3. Organization id for mutations taken from **server session**, not client body.
4. `authorizeOrganizationAction` / `authorizePlatformAction` before marketplace reads/writes.
5. Invitation accept requires verified email match.
6. Draft anonymous sessions: random token cookie; SHA-256 stored; SameSite=Lax; httpOnly.
7. Draft POST body size limit (`maxRequestBytes = 8192`) and per-session create rate (~20 / 10 minutes) in drafts route.
8. Zod validation on untrusted inputs (contracts).
9. Proposal prices constrained by regex (injection of non-numeric amounts rejected).
10. `/dev/email` gated to non-production + flag.
11. Compose binds Postgres/Redis to loopback.

## Findings

| ID | Severity | Finding | Evidence | Verification |
|---|---|---|---|---|
| SEC-01 | HIGH | No production email provider — verification/reset links may sit in DB outbox | `EMAIL_DELIVERY`, `email_messages` | Config review |
| SEC-02 | HIGH | Nest marketplace APIs absent; risk is future endpoints skipping access helpers | `apps/api` module list | Design review |
| SEC-03 | MEDIUM | Better Auth rate limit in-memory (per process), not distributed | security.md | Code/config |
| SEC-04 | MEDIUM | No MFA | auth surfaces | Feature absence |
| SEC-05 | MEDIUM | No file upload pipeline → no malware/type checks yet, but also no upload attack surface | schema lacks files | Absence |
| SEC-06 | MEDIUM | Proposal admin can list submissions but cannot formally shortlist in-app — offline awarding bypass risk | admin proposals UI list-only | Workflow review |
| SEC-07 | LOW | Domain status strings exposed in UI without localization — not a security issue | frontend | n/a |
| SEC-08 | LOW | OpenAPI/Swagger on API may expand attack surface when more endpoints land | Nest swagger usage on me/health | Config |
| SEC-09 | INFORMATIONAL | `.env.example` documents `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`, empty `OPENAI_API_KEY` | `.env.example` | Names only |
| SEC-10 | INFORMATIONAL | CI runs `pnpm audit --audit-level=high` | `.github/workflows/ci.yml` | Process |
| SEC-11 | MEDIUM | XSS: React escaping default; rich HTML not used heavily — residual risk if future markdown/HTML briefs rendered unsafely | publicBrief as text | Code review |
| SEC-12 | LOW | CSRF: Better Auth origin checks; Server Actions rely on Next’s built-in protections — UNVERIFIED full matrix | framework defaults | Framework docs + spot check |

## Multi-tenancy / IDOR

For implemented project/opportunity/proposal paths, reads are scoped by membership and match rows.  
**Not verified:** exhaustive IDOR fuzzing of every UUID. Integration tests provide partial assurance.

Cross-org access via guessing UUID: should return not_found/forbidden via `getProject` / `getMatchedOpportunityForProvider` patterns — CONFIRMED pattern exists; exhaustive proof UNVERIFIED.

## Privilege escalation

Platform ops require `organization.kind = 'platform'` membership. Seed script creates demo platform org — treat seed credentials as local-only.

Members cannot `provider:manage` (list profile) — role matrix enforces.

## Secrets management

No vault integration. Local `.env` expected. Do not commit real secrets (gitignore assumed; not re-audited byte-by-byte).

## Headers / CORS / SSRF

- Security headers suite: not comprehensively configured in Next (TECHNICAL INFERENCE / UNVERIFIED full header set).
- SSRF: no outbound URL-fetch features found in marketplace path.
- Webhook verification: N/A (no payment webhooks).

## Classification note

No CRITICAL remote RCE/SQLi confirmed. Highest practical risks today are **operational** (email/outbox, secret hygiene) and **process** (awarding outside system; future Nest footguns).

## Recommendations (audit only)

1. Keep using shared `authorize*` helpers for any new Nest modules.  
2. Add `proposal:evaluate` platform permission before shortlist APIs.  
3. Integrate real email before any shared environment.  
4. Add distributed rate limits when scaling beyond one Node process.  
5. Never log verification tokens or proposal commercial data verbosely in production.
