# ADR 0009 — Multi-requirement opportunities

## Status

Accepted (2026-12-01)

## Context

Blinkera must support one Business Project that needs many provider categories (e.g. software + UI/UX + marketing + legal). The previous unique constraint `opportunities_project_unique` forced a single opportunity per project and collapsed the product into a one-category marketplace.

## Decision

1. Persist `project_requirements` rows linked to a project (and optionally an analysis).
2. Allow many opportunities per project.
3. Link an opportunity to at most one requirement (`opportunities.requirement_id` unique when set).
4. AI may **suggest** requirements; Operations prepares/publishes opportunities; AI never auto-publishes.

## Consequences

- Matching and proposal evaluation stay per opportunity/category.
- Legacy projects without requirements can still prepare a single opportunity via the legacy path.
- Ops UI must surface requirements as first-class review units.
