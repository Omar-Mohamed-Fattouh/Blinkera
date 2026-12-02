# Blinkera Quality Report

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md)

## Environment notes

- App: `@blinkera/web` (Next) on Vercel `frontend` rootDirectory
- Quality gate: `pnpm run check` (lint + typecheck + vitest + build)
- Playwright smoke: **not present** (BL-012 OPEN)
- Lighthouse / axe: **not measured this cycle** (BL-020 / BL-017 OPEN)

## Known blockers (honest)

- Interim Next server actions → `@blinkera/database` BFF
- Nest marketplace modules not migrated (`health`, `me` only)
- Paymob / live payments not configured
- Production email provider may be absent
- OpenAI optional; deterministic/NLP fallbacks must stay labeled

## Security snapshot

- Watch items: Nest public readiness, IDOR suite depth, never expose staff passwords in production HTML
- `/dev/email` must remain gated / `notFound` when disabled

### Authz / architecture findings (2026-12-02)

Evidence: [Audit authentication](d2cd48ec-a270-4b6f-a0ad-505e262a5db2), [Explore architecture](23158880-95b9-4126-91ea-213666c7b12d)

| Severity | Finding | Action |
|---|---|---|
| **P0** | Sandbox payment action auto-confirms via `processSandboxWebhook` after create | **Fixed BL-026** — create stays PENDING; confirm/webhook require `BLINKERA_SANDBOX_AUTO_CONFIRM=true` and never in production |
| **P0** | Many server actions only `requireUser` / verified session; rely on DB `authorize*` alone | **Fixed BL-027** — CFM finance/ops/support mutations use matching workspace guards before DB authorize |
| **P1** | Nest is thin (`health` + `/v1/me`); marketplace authz is Next BFF + `database/src/access.ts` only | Incremental Nest migration; don’t expose Nest as full API yet |
| **P1** | Staff nav not role-aware (finance/support/CEO see ops links); finance UI shows unlock controls needing `chat:unlock` | **Fixed BL-028** — role-resolved staffMode + finance nav without `/admin*`; unlock UI ops-only |
| **P1** | `database` → `@blinkera/ai` dependency inversion; frontend ~69 `@blinkera/database` imports | Track under CIP-5 Nest/BFF unwind |
| **P1** | No finance/support invite/seed path; invite contract limited to admin/member | **Fixed BL-029** — BA roles + seed seats + platform invite roles + account invite UI |
| **P2** | Local staff credential prefill when `NODE_ENV !== production` | Keep prod-safe; avoid on shared staging |

## Visual review (CIP-2)

| Route | Check | Result |
|---|---|---|
| `/en/how-it-works` | Desktop layout | **Pass** — 200; compact article + CTAs; footer company links present |
| `/ar/for-buyers` `/en/terms` `/ar/privacy` `/en/faq` | HTTP | **Pass** — all 200 |
| `/ar/login` | Compact card | **Pass** — quiet AuthShell retained (no split panel) |

## BL-029 verification (2026-12-02)

| Check | Result |
|---|---|
| Seed seats | **Pass** — `db:seed-platform-owner` creates `finance@` + `support@` with roles finance/support |
| Invite contract | **Pass** — platform roles include finance/support; tenant limited to admin/member (`tests/invitation-roles.test.ts`) |
| Better Auth AC | **Pass** — `blinkeraOrgRoles` registers finance/support |
| Live finance seat | **Pass** — login → Enter finance desk → `/en/finance`; nav omits `/admin*` |
| RTL | **Pass** — `/ar/finance` Arabic UI + finance-only nav |
| Mobile | **Pass** — finance workspace screenshot at 390×844 |
| Unlock hidden for finance | **Pass** — no unlock policy section on finance page |
| Typecheck + web build | **Pass** |

## BL-028 verification (2026-12-02)

| Check | Result |
|---|---|
| Finance nav omits ops-only routes | **Pass** — `/admin`, `/admin/opportunities`, `/admin/commerce` absent (`platformStaffNavByMode.finance` + DashboardShell) |
| Role resolver | **Pass** — `resolvePlatformStaffNavMode` unit coverage for owner/finance/support/member |
| Unlock UI | **Pass** — finance page unlock policy section ops-only; message unlock controls ops-only |
| Staff pages use resolved mode | **Pass** — finance/inbox/audit/disputes/CEO/ticket detail |
| Typecheck + web build | **Pass** |

## BL-027 verification (2026-12-02)

| Check | Result |
|---|---|
| Finance mutations BFF-gated | **Pass** — policies, overrides, payouts, refunds, reconciliation, transaction/milestone transitions, sandbox confirm use `requirePlatformFinanceWorkspace` |
| Support/ops mutations BFF-gated | **Pass** — ticket transition, ops conversations, SLA, disputes open/archive use support/ops guards; chat unlock requires ops |
| UI alignment | **Pass** — finance unlock policy + message unlock controls hidden without ops; transaction staff controls role-gated |
| Auth redirects | **Pass** — `/en|/ar/finance` and `/en/transactions/demo` → 307 unauthenticated |
| RTL / mobile | **Pass** — `/ar/login` `dir=rtl`; mobile 390×844 screenshot compact |
| Typecheck + web build | **Pass** |

## BL-026 verification (2026-12-02)

| Check | Result |
|---|---|
| Create intent no longer auto-succeeds | **Pass** — `createSandboxPaymentAction` records PENDING + `payment_intent_created` audit only |
| Confirm gated by env helper | **Pass** — `confirmSandboxPaymentAction` + `processSandboxWebhook` require `sandboxPaymentConfirmEnabled()` |
| Production hard-off | **Pass** — helper false when `NODE_ENV=production` even if flag true (`tests/server-env.test.ts`) |
| Webhook route gate | **Pass** — live `POST /api/payments/sandbox/webhook` → **403** `sandbox_confirm_disabled` (local dev, flag false) |
| Transaction UI honesty | **Pass** — create vs confirm split; confirm controls only when flag on; EN/AR strings |
| Typecheck + web build | **Pass** — `@blinkera/web` / `database` / `config` typecheck; `next build` green |
| Unit tests | **Pass** — env gate + webhook rejection (`tests/server-env.test.ts`, `tests/cfm-support-payments.test.ts`) |

## Test posture

- Domain/unit suites under `tests/` (including CFM progressive tiers + sandbox confirm gate)
- API package has Nest unit tests for thin surface
- Do not delete failing tests to greenwash — fix or document

## Remaining risks

1. Design inconsistency across older desk pages (ops density)
2. Incomplete E2E coverage for shortlist → buyer recommendations
3. Architecture drift while BFF remains
4. Legal pages are **draft product copy**, not counsel-approved
5. BL-030 Nest/BFF unwind still OPEN

## CIP-2 exit criteria

- Public pages live EN+AR
- Design system doc committed
- Auth remains compact (no split hero)
- `pnpm` focused typecheck/lint for touched packages
- Master execution updated with evidence
