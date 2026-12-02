# Blinkera Security Audit

**Audit date:** 2026-12-02  
**Scope:** Local application code + browser authz probes. No production systems. Secrets from `.env` were **not** printed.

## Permission matrix (from code)

Source: `packages/domain/src/authorization.ts` + `database/src/access.ts`

### Organization roles → permissions

| Permission | owner | admin | member |
|---|---|---|---|
| organization:read/update/delete | ✓ / ✓ / ✓(owner) | ✓ / ✓ / — | ✓ / — / — |
| member:invite/remove | ✓ | ✓ | — |
| request/project create/read/update | ✓ | ✓ | ✓ |
| provider:read/manage | ✓ | ✓ | read only |
| opportunity:respond | ✓ | ✓ | ✓ |
| negotiation:read/post | ✓ | ✓ | ✓ |
| agreement:read/manage | ✓ | ✓ | read only |

### Platform roles (platform org membership)

| Permission | owner/admin | member |
|---|---|---|
| project:review, opportunity:*, proposal:*, negotiation:moderate, agreement:record, commerce:* | Full set | Limited (review/read/evaluate/moderate/commerce:read) |

**Server enforcement:** marketplace repositories commonly call `authorizeOrganizationAction` / `authorizePlatformAction` (verified across `database/src/*.ts`). Hidden UI is not the only control — good baseline.

---

## Findings

### SEC-00 — Unauthenticated `/dev/email` outbox (token theft)
- **Severity:** P1
- **Type:** SECURITY
- **Evidence:** `frontend/src/app/[locale]/dev/email/page.tsx` gated only by `devEmailOutboxEnabled()` (`NODE_ENV !== 'production'` && `BLINKERA_DEV_EMAIL_OUTBOX === 'true'`); **no session check**. Confirmed by [Security and authz audit](9df3e9ef-3725-4507-9422-31bf31976989).
- **Expected:** Auth-gated (ops-only) or impossible to hit without local secrets
- **Actual:** Anyone who can reach the host can read verify/reset/invitation links → account takeover on shared non-prod hosts
- **Fix:** Require authenticated platform staff; 404 when flag off; never enable on shared staging

### SEC-01 — Local ops credentials rendered in UI (non-production)
- **Severity:** P2 (P1 if staging uses `NODE_ENV=development`)
- **Type:** SECURITY
- **Evidence:** `/en/ops` when buyer denied access showed email/password `ops@blinkera.local` / `BlinkeraOpsLocal1!` (`ops/page.tsx` gated by `NODE_ENV !== 'production'`)
- **Expected:** Staff bootstrap via secure docs/seed only
- **Actual:** Any visitor/session hitting ops denial in non-prod sees passwords
- **Fix:** Remove password from HTML; link to seed command only; never ship to shared staging without production NODE_ENV

### SEC-02 — Nest API auth/database not ready
- **Severity:** P1 (architecture risk)
- **Type:** SECURITY / ARCHITECTURE
- **Evidence:** `GET http://localhost:3001/health` → `auth: disabled`, `database: missing`
- **Risk:** Target topology says Nest owns authz; current marketplace BFF is Next→DB. Dual paths can diverge.
- **Fix:** Do not expose Nest publicly until session guard + DB wired; migrate with parity tests

### SEC-02b — Org kind not enforced in authorize helpers / most actions
- **Severity:** P2
- **Type:** SECURITY
- **Evidence:** `database/src/access.ts` `authorizeOrganizationAction` checks membership + permission only — **not** `organization.kind`. Layouts enforce customer/provider; actions mostly use `readActiveOrganization()` only ([Security and authz audit](9df3e9ef-3725-4507-9422-31bf31976989)).
- **Risk:** Dual-membership users can exercise the wrong capability set against the active org (authz-model bypass of UI intent)
- **Fix:** Enforce kind in `authorizeOrganizationAction` (or every mutating action)
### SEC-04 — Hydration error overlays degrade security UX
- **Severity:** P3
- **Type:** SECURITY-adjacent / UI
- **Evidence:** Dev overlays intercept clicks; can train users to ignore warnings
- **Fix:** Eliminate hydration mismatches (`SiteHeader`, `admin/page`, `projects/page`)

### SEC-05 — Softa / demo credentials in docs and seeds
- **Severity:** P3 (local-only expected)
- **Type:** SECURITY
- **Evidence:** README + seed scripts document local passwords
- **Fix:** Keep labeled local-only; rotate before any shared environment

### SEC-06 — Buyer advanced status controls
- **Severity:** P3 (suspected)
- **Type:** SECURITY / AUTHORIZATION
- **Evidence:** Project detail exposes “Mark approved / needs_clarification / cancelled” to buyer
- **Need:** Confirm server-side allowed transitions cannot escalate into ops-only states
- **Fix:** Audit `projects` transition guards; hide ops-only actions from buyer UI

### SEC-07 — Cross-tenant IDOR
- **Severity:** Not fully proven / partially mitigated
- **Type:** SECURITY
- **Evidence:** Repository pattern requires org membership + resource joins; buyer blocked from `/admin`
- **Gap:** Systematic IDOR suite across every ID param not completed this pass
- **Fix:** Add automated cross-tenant tests for project/opportunity/proposal/agreement IDs

### SEC-08 — Payments honesty
- **Severity:** P2 product/security integrity
- **Type:** DATA_INTEGRITY
- **Evidence:** Commerce UI states ledger ≠ payment; no Paymob
- **Status:** Good honesty currently; must preserve when integrating payments

### SEC-09 — No CSRF token beyond SameSite cookie model
- **Severity:** P3 / needs review
- **Type:** SECURITY
- **Evidence:** Server Actions + Better Auth cookies (typical Next pattern)
- **Fix:** Document cookie SameSite/secure settings; verify Better Auth defaults in deploy config

---

## Verified positive controls

1. Unauthenticated protected route redirects to login.
2. Buyer cannot open ops desk (platform membership required).
3. Provider opportunities require match rows (not open browse).
4. Money helpers are decimal-safe; no fake payment success observed.
5. AI outputs are Zod-validated in `@blinkera/ai` paths (code).

## Untested / blocked

- Production cookie flags over HTTPS
- Password reset token abuse
- Invitation takeover
- Rate limiting / lockout
- Full IDOR matrix
- Dependency CVE triage beyond CI `pnpm audit` presence
