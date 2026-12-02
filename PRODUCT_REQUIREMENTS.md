# Blinkera Product Requirements

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md)  
**Vision:** [docs/product/BLINKERA_PRODUCT_VISION.md](docs/product/BLINKERA_PRODUCT_VISION.md)

## Product

Blinkera is an AI-powered B2B discovery, sourcing, and managed brokerage platform. It helps buyers discover what they need, then connect to matched providers through Operations-mediated opportunities, proposals, and commercial records.

**Promise:** From business idea → qualified providers, comparable proposals, and real commercial opportunities — with honest AI labeling.

## Roles

| Role | Org kind | Primary workspace |
|---|---|---|
| Buyer | `customer` | `/projects`, `/discover`, `/recommendations` |
| Provider | `provider` | `/provider`, `/opportunities`, `/proposals` |
| Operations | `platform` (ops admin) | `/admin`, `/ops/inbox` |
| Finance | `platform` (finance permission) | `/finance` |
| Support | `platform` (support permission) | `/support`, `/ops/inbox` |
| CEO | `platform` (CEO seat) | `/blinkera-ceo` |

## Core journeys (acceptance summary)

1. **Buyer:** register → org → discover/project → AI blueprint/analysis → submit → ops publish → receive shortlists → agree → transaction records → review when eligible.
2. **Provider:** register → company profile → list → matched opportunities → proposal → selection → transaction → payout records (sandbox until Paymob).
3. **Operations:** review project → publish opportunities → evaluate/shortlist → manage unlock/tickets/disputes.
4. **Finance:** policies/versions → calculations → ledger → payouts/reconciliation (no fake paid states).

## Non-negotiables

- No fake AI, payments, verification, reviews, or metrics.
- Server-side authz and tenant isolation.
- Decimal-safe money; immutable policy versions on commercial rows.
- Frontend must not own commercial rules long-term (Nest migration incremental).

## Module checklist

| Module | Requirement | Status (2026-12-02) |
|---|---|---|
| Public website | Home + how-it-works + audience pages + legal | Partial — home/start; dedicated public pages in CIP-2 |
| Auth | Join/login/register/reset; buyer vs provider intent | Working (compact UI) |
| Buyer workspace | Projects, discovery, clarifications, recommendations | Partially working |
| Provider workspace | Profile, onboarding, opportunities, proposals | Working / partial depth |
| Ops | Desk, publish, shortlist, inbox, audit | Working; desk density OPEN (BL-010) |
| Finance | Policies, progressive tiers, ledger, payouts | Working (sandbox payments) |
| AI | Discovery, blueprint, matching, evaluation | Working with honesty labels; golden eval VERIFIED (AI-10) |
| CEO | Live counts + ledger; no invented GMV | Working |
| Platform admin users/categories UI | Full admin console | Missing (BL-014) |
| Live payments | Paymob or equivalent | Missing / not configured |

## Acceptance for “done”

A feature is done only when the journey works, authz is enforced, UI is responsive EN/AR, errors/empty/loading exist, tests or visual verification pass, and docs are updated honestly.
