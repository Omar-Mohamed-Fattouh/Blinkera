# API architecture

## 1. Style

- Primary: REST JSON over HTTPS  
- Contract: OpenAPI 3 from NestJS (`apps/api`)  
- Validation: Zod / class-validator DTOs aligned with `@blinkera/contracts`  
- Errors: problem+json style or NestJS standardized filter; no SQL leakage  

## 2. Authn / authz

- Session cookies issued by Better Auth (web origin).  
- NestJS `AuthGuard` resolves session → user → active organization → membership.  
- Permission guard checks domain policy.  
- Idempotency keys on payment and proposal submit endpoints.

## 3. Route map (target)

### Identity (partially on Next today)
- `POST /auth/*` — Better Auth handler (may remain on web or be proxied)
- `GET /me`, org membership list, invitations

### Customers / providers
- `CRUD /organizations/:id/profile`
- Provider verification submit/review
- Capabilities, categories, service areas

### Projects
- `POST/GET /projects`
- `GET/PATCH /projects/:id`
- Requirements, clarifications, attachments (signed upload session)
- `POST /projects/:id/analysis` → enqueues AI job
- `POST /projects/:id/requirements/approve`

### Opportunities (admin / platform)
- Prepare, edit brief, set eligibility, publish, close
- Invitations and match runs

### Provider marketplace
- List invited opportunities
- Get sanitized opportunity
- Submit proposal / revise / withdraw

### Evaluation / recommendations
- Run deterministic score
- Enqueue AI evaluation
- Human shortlist with mandatory rationale
- Customer-facing recommendation read models

### Commercial
- Agreements, fee preview, accept
- Payment intents, webhook endpoints (signature verified)
- Commissions, invoices, settlements

### Execution
- Milestones, updates, disputes, reviews

### Admin
- Categories, fee policies, prompts, audit search, health

## 4. Versioning

- Prefix `/v1` for NestJS public API.  
- Breaking changes require new version or additive fields only.

## 5. Migration from Next handlers

| Current | Target |
|---|---|
| `POST/GET /api/requests/drafts` | Projects/requirements module |
| Server actions for projects/providers | NestJS controllers + web client |
| Better Auth catch-all | Remains compatible; shared cookie domain |

During migration, web may call NestJS via server-side fetch with forwarded cookies.

## 6. Rate limiting

- Auth and proposal submit: stricter limits  
- Prefer Redis-backed limits for multi-instance  
- Current Better Auth in-memory limit is per process only (documented debt)

## 7. Observability

- Correlation id middleware  
- Structured logs with org/user ids where safe  
- OpenTelemetry hooks (Phase 13 hardening)
