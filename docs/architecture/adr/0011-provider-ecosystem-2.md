# ADR 0011 — Provider Ecosystem 2.0 foundations

## Status

Accepted — 2026-12-02

## Context

The existing provider profile (`summary`, `service_area`, flat category checkboxes, free-text capabilities, draft/listed) is insufficient for factories, workshops, suppliers, logistics, software firms, and professional services. The product needs managed provider types, verification levels distinct from directory listing, hierarchical taxonomy, and progressive onboarding — without breaking category-based opportunity matching.

## Decision

1. **Preserve** `draft`/`listed` listing, exact leaf-category matching, and `syncPublishedMatchesForProvider`.
2. **Add** managed `provider_types` table (seeded catalog, extensible in DB).
3. **Add** profile identity/verification fields; listing ≠ verification (ADR 0003 unchanged).
4. **Add** taxonomy parent groups via `categories.parent_slug`; matching remains on leaf slugs only.
5. **Ship progressively**: portfolio / work-history stubs, verification document submit+ops review, deterministic AI opportunity recommendations, and proposal assistant checklists may land before CEO center and synthetic 10k datasets (`BLINKERA_MASTER_EXECUTION.md`).
6. **Refuse** destructive production resets for synthetic data; isolated seed commands only.
7. **Keep honesty labels**: deterministic adapters must not claim generative AI, win probability, or fabricated ratings.

## Consequences

- Provider UI collects business type and identity while keeping the category form for matching.
- Completeness is a field checklist, not a reputation score.
- Ops can accept/reject verification documents (`provider:verify`) without auto-listing the provider.
- CEO Intelligence Center and large synthetic marketplaces remain later phases.
