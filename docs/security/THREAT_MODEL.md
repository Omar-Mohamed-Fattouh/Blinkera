# Security threat model (initial)

## 1. Assets

- User credentials and sessions  
- Customer project IP and attachments  
- Provider commercial terms  
- Fee policies and financial ledger  
- AI prompts and internal notes  
- Admin capabilities  

## 2. Trust boundaries

| Boundary | Control |
|---|---|
| Browser → Web/API | TLS, validated input, CSRF where cookie mutations need it, secure cookies |
| Web → API | Session validation, no trusted client roles |
| Worker → DB/AI/email | Job auth via internal network + least privilege credentials |
| Payment webhooks | Signature verification, idempotency |
| File uploads | Type/size validation, private bucket, signed URLs, malware scan hook |
| AI provider | Redacted context, no secrets in prompts, output validation |

## 3. Top threats and mitigations

| Threat | Mitigation |
|---|---|
| IDOR across orgs | Membership checks; tests for cross-tenant denial |
| Privilege escalation via client role | Ignore client role; load membership server-side |
| Mass assignment | Strict DTOs/Zod; explicit allowlists |
| Session theft | HTTP-only Secure SameSite cookies; password reset revokes sessions |
| Fake email verify | Outbox ≠ delivery; production requires real transport |
| Prompt injection | Untrusted content labeling; no privileged tools for model |
| Payment replay | Idempotency keys; webhook event store |
| Honest-looking failures | No success fallbacks on infra errors |
| Admin misuse | Audit logs + mandatory override reasons |

## 4. Egyptian / regulatory note

Design for applicable requirements; do not invent certifications. Tax, privacy, contracting, and payment compliance remain subject to professional review. Keep checklists in `docs/security/` as they are authored.

## 5. Current gaps

- No RLS in PostgreSQL (app-enforced tenancy)  
- In-memory auth rate limit per process  
- No malware scanning integration yet  
- No platform admin audit UI  
- Docker/production secret manager not verified here  

## 6. Definition for “secure enough to proceed”

Each new module ships with: input validation, authz tests, audit for sensitive mutations, and no unverified external side effects.
