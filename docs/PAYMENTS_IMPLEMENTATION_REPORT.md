# Blinkera Payments Implementation Report

**Date:** 2026-12-06  
**Scope:** Platform-fee Stripe Test Mode integration (no escrow, no Connect, no project-budget collection)  
**Update:** Buyer service-fee gate + in-app Payment Element before Submit-to-Ops

## 1. Initial repository findings

- No Stripe SDK, env vars, Checkout, or webhook existed.
- Payments used a sandbox `PaymentProviderPort` + Paymob stub.
- Commission policies + ledger were the real finance core (agreement-scoped).
- Some CFM shapes assumed collecting deal amounts / provider payouts — incompatible with fee-only model.

## 2. Previous defects / gaps

- Fake-success path already gated (`BLINKERA_SANDBOX_AUTO_CONFIRM`).
- Hardcoded sandbox webhook signature (dev-only).
- No invoices / configurable platform pricing / Stripe readiness gate.
- No Buyer/Provider Stripe billing UX.
- Submit-to-Ops (`approveProjectAnalysis`) was not payment-gated.
- Platform Checkout redirected away from Blinkera for fees.

## 3. Final architecture

```
Project Review (awaiting_review)
  → /projects/:id/pay fee breakdown (server quote)
  → createBuyerServiceFeePaymentIntent (auth + tenant + pricing snapshot)
  → Stripe PaymentIntent + in-app Payment Element
  → Stripe webhook payment_intent.succeeded (signature + idempotency)
  → invoice paid + project.buyer_service_fee_status=paid
  → approveProjectAnalysis unlocked (backend-enforced)

Org /billing (non-project fees)
  → createPlatformFeeCheckout → Stripe Checkout Session (unchanged secondary path)
```

Domain stays provider-agnostic via `PaymentProviderPort` + `quotePlatformPrice`.

## 4. Implemented features

- Stripe adapter (`database/src/stripe-adapter.ts`) — Checkout + PaymentIntent
- Configurable pricing engine (`shared/domain/src/platform-pricing.ts`) + budget parser
- Platform invoices + pricing rules tables
- Project-linked buyer service fee PaymentIntent + Payment Element UI
- Backend gate on `approveProjectAnalysis` via `projectHasVerifiedBuyerServiceFee`
- Finance admin versioned buyer fee % CRUD + legacy unpaid ops list
- Webhook route `/api/payments/stripe/webhook` (Checkout + PaymentIntent events)
- Live readiness modes: `TEST_MODE` / `LIVE_NOT_CONFIGURED` / `LIVE_READY` / `LIVE_DISABLED`
- Explicit business boundary copy in UI (not project budget / not escrow)

## 5. Database changes

Migration `database/drizzle/0037_platform_stripe_billing.sql`:

- `platform_pricing_rules`
- `platform_invoices`
- `platform_invoice_lines`
- Extend `payment_intents` (`purpose`, `public_reference`, `checkout_session_id`, `platform_invoice_id`, `pricing_snapshot_json`)

Migration `database/drizzle/0038_buyer_service_fee_gate.sql`:

- `projects.buyer_service_fee_status` / `paid_at` / `invoice_id`
- `platform_invoices.project_id` + `reference_amount`
- `payment_intents.project_id`
- Legacy backfill `not_required_legacy` for already-approved unpaid projects
- Active buyer fee rule supersession → `PERCENTAGE_OF_REFERENCE` Test seed `2.00%` USD (admin-configurable)
- Allow provider id `stripe`
- Seed default fixed USD rules (configurable — not hardcoded business policy forever)

## 6. API endpoints

| Endpoint | Role |
|----------|------|
| `POST /api/payments/stripe/webhook` | Stripe signed webhooks |
| Server action `startPlatformCheckoutAction` | Starts Checkout |
| Existing sandbox webhook retained | Dev sandbox only |

## 7. Stripe integration details

- Official `stripe` SDK v23 (API `2026-11-18.endive`)
- Checkout Sessions (`mode=payment`) for platform fees
- Amounts calculated server-side from pricing rules
- Secret key never exposed to frontend
- Publishable key available for future Elements; Checkout-hosted for now

## 8. Webhook event coverage

Handled:

- `checkout.session.completed` (skips unpaid async)
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`

Idempotency via `payment_webhook_events (provider_id, idempotency_key)`.

## 9. Security measures

- Auth + org membership required for checkout
- Amounts not trusted from client
- Webhook signature required
- Live charges blocked unless `LIVE_READY` + `sk_live_` + webhook secret
- Secrets only in ignored `.env*` files
- Success URL is UX only — fulfillment requires webhook confirmation

## 10–13. Workflows

- Buyer: `/billing` → buyer fee → Stripe Checkout → success/cancel → webhook settles invoice
- Provider: `/billing` → opportunity access fee → same path
- Finance: `/finance` shows Stripe mode, readiness, succeeded fee counts, invoices
- Refunds: existing staff refund path remains for sandbox; Stripe refund helper exists in adapter (ops wiring incremental)
- Subscriptions: pricing method `SUBSCRIPTION` supported in engine; recurring Stripe Billing not fully productized yet

## 14. Automated test results

See CI / local vitest run evidence in the session summary. Covered:

- Fixed + percentage quotes
- Min/max clamps
- Stripe readiness gates
- `/billing` path allowlist

## 15. Browser E2E

Manual Stripe Checkout against live Test Mode requires:

1. Migrated DB
2. Local `STRIPE_SECRET_KEY=sk_test_…`
3. Stripe CLI: `stripe listen --forward-to localhost:3000/api/payments/stripe/webhook`
4. Signed-in org user opens `/billing` and pays with Stripe test card `4242…`

## 16. Performance

- Indexed checkout session + invoice foreign keys
- Webhook returns quickly after idempotent write
- Finance overview limited to latest 100 rows

## 17. Deployment

1. `pnpm db:migrate`
2. Set Stripe env vars on Vercel (test keys only for now)
3. Configure Stripe webhook endpoint to production URL `/api/payments/stripe/webhook`
4. Keep `BLINKERA_STRIPE_LIVE_READINESS=LIVE_NOT_CONFIGURED` until eligible entity exists

## 18. Environment variables

```
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
BLINKERA_STRIPE_LIVE_READINESS=LIVE_NOT_CONFIGURED
BLINKERA_PUBLIC_APP_URL=https://your-domain
```

Never commit real secrets.

## 19. Buyer service-fee gate evidence (2026-12-06)

- Unit: `tests/buyer-service-fee-gate.test.ts` — 50,000 @ 2% → `1000.00`; budget parse; ops-submit entitlement helpers
- Unit: `tests/platform-pricing.test.ts` — pricing engine + `/projects/:id/pay` path allowlist
- Nest: `backend/src/projects/projects.service.test.ts` — fee fields + buyerDecision mapping
- Migration applied locally: active `PERCENTAGE_OF_REFERENCE` rule v2 @ 2.00% USD; 41 legacy projects `not_required_legacy`, 65 `required`
- Web typecheck (`@blinkera/web`) passes after Payment Element + gate wiring
- Charge currency follows the active pricing rule (Test seed **USD**). Project budget text (e.g. EGP 50,000) is display/reference only and is not silently rewritten. If the Stripe Test account rejects a currency, change the rule currency in Finance — do not invent a silent conversion.

## 20. Outstanding blockers

- Egypt is not currently a Stripe-supported country for live business onboarding
- Full Stripe Billing subscriptions UI not shipped
- Agreement ledger still agreement-scoped (platform receipts tracked on invoices/intents)
- Provider entitlement gating after paid opportunity access needs product policy wiring per opportunity
- Browser E2E against live Stripe Test Mode Payment Element depends on local Stripe CLI webhook forwarding + secrets
- EGP may not be chargeable on the current Stripe Test account; fee currency remains admin-configurable (seed USD)

## 21. Live-payment readiness assessment

**Not ready for Live Mode.**

- Test Mode: supported when `sk_test_` + publishable key are configured; project fee uses Payment Element
- Live Mode: blocked by readiness gate + country eligibility; requires verified eligible legal entity, live keys, webhook secret, and explicit `LIVE_READY`
