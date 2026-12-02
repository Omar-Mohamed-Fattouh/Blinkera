# ADR 0013 — Communication, Financial & Transaction Management (CFM)

**Status:** Accepted  
**Date:** 2026-12-02  
**Related:** [SYSTEM_DESIGN.md](../../../SYSTEM_DESIGN.md), [BLINKERA_MASTER_EXECUTION.md](../../../BLINKERA_MASTER_EXECUTION.md)

## Context

Blinkera had proposal-scoped negotiation threads, in-app notifications, flat commission policies, and an append-leaning ledger on agreement record — but no unified conversations, support tickets, chat unlock policy, progressive commissions, commerce transactions/milestones, payment adapter, or payouts.

## Decision

1. **Topology:** CFM ships on the interim Next.js BFF → `@blinkera/database` → `@blinkera/domain` path. Nest remains smoke-only until slices migrate.
2. **Conversations:** New polymorphic `conversations` / `messages` model. Preserve `negotiation_*` tables; bridge via `source_negotiation_thread_id`.
3. **Support:** Tickets own a `SUPPORT_TICKET` conversation; immutable status events; configurable categories.
4. **Chat unlock:** Domain policy + persisted unlock decision; every message write/read goes through server-side access checks.
5. **Commission:** Extend domain calculator with progressive marginal tiers; immutable calculation snapshots; overrides are new audited records.
6. **Payments:** `PaymentProviderPort` with sandbox adapter only. Paymob stub stays `not_configured`. No escrow claims. No success without verified sandbox/provider confirmation.
7. **Staff roles:** Platform membership roles add `support` and `finance` beside Ops (`owner`/`admin`) and CEO (`member`).

## Consequences

- Migrations start at `0026_*`.
- CEO/Finance metrics must separate GMV, earned commission, and collected cash.
- Attachment downloads inherit conversation ACL.
