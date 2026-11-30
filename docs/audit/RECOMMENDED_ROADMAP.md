# Recommended Implementation Roadmap (Audit-Derived)

Priorities weight: business value × dependency order × security/integrity × risk.

**Do not treat this as authorization to start coding in the audit session.** It is the ordered plan after the audit.

## Phase A — Close the brokerage decision loop (now)

1. **Deterministic proposal scoring**  
   - Category-configurable weights in domain  
   - Persist scores + explanation fields  
   - Tests for scoring purity and tenant isolation  

2. **Admin shortlist with override reason**  
   - Platform permissions: evaluate/shortlist  
   - Transitions: submitted → under_review → shortlisted/rejected  
   - Audit events  

3. **Customer recommendation UI (read-only until accept)**  
   - Show only shortlisted proposals  
   - Explicit Blinkera intermediary disclosure  

4. **Automated E2E** of existing verified path + new shortlist path  

*Exit criterion:* Demo can go submit→match→propose→score→shortlist→customer view without offline spreadsheets.

## Phase B — Integrity & operations hardening

1. Production email provider (replace outbox for shared envs)  
2. Sanitize opportunity public briefs (no internal analysis leakage)  
3. Expand provider profile fields needed for richer **deterministic** matching (geo/service area already partial)  
4. Document README/inventory to match reality  
5. Decide and record Nest migration schedule (or temporary BFF ADR amendment)

## Phase C — Nest migration of proven aggregates

Order: Opportunities → Proposals → Projects/Analysis → Providers  
Rules: contract tests; feature flags; keep Next actions until parity.

## Phase D — Labeled AI assistance

1. OpenAI (or other) adapter behind `adapter='openai'`  
2. Zod-validate outputs; store prompt version + raw/parsed  
3. Never auto-publish, auto-shortlist, or auto-award  
4. Token/cost logging table  
5. Evaluation harness comparing deterministic vs model notes

## Phase E — Commercial layer

1. Agreement artifact + party disclosure  
2. Commission/fee policy engine (decimal-safe ledger)  
3. Invoice records  
4. Payment provider sandbox (Paymob or chosen) with idempotent webhooks — only with legal/contract readiness  
5. Explicitly **no escrow claims** without licensed arrangements (AGENTS.md)

## Phase F — Collaboration & execution

1. Messaging/negotiation threads  
2. File vault with ACL  
3. Milestones  
4. Disputes/reviews  
5. Notifications (email/in-app) via worker queues  

## Explicit non-goals near-term

- Microservices split  
- Replacing Drizzle or Better Auth  
- Full UI redesign for its own sake  
- Marketing “AI marketplace” claims beyond deterministic+human process  

## Suggested sequencing diagram

```
A1 scoring → A2 shortlist → A3 customer recs → A4 E2E
        ↘ B email/docs/sanitize
C Nest migrate in parallel after A2 stable
D AI only after C or behind isolated adapter with approval
E finance after accept path exists
F collab/execution last
```
