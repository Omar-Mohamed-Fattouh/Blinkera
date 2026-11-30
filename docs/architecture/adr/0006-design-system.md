# ADR 0006 — Design system (Tailwind + shadcn migration)

## Status

Accepted (2026-11-30)

## Context

The directive requires Tailwind CSS, shadcn/ui, Radix, and Lucide. Existing screens use intentional monochrome CSS (ADR 0002 deferred Tailwind to avoid two style systems mid-auth).

## Decision

1. Introduce Tailwind CSS + shadcn/ui + Radix + Lucide in `packages/ui` and new surfaces.
2. Migrate existing monochrome pages incrementally; do not restyle every screen in one PR.
3. Keep black/white/charcoal enterprise visual language; avoid decorative AI-dashboard aesthetics.
4. English-first with RTL/Arabic readiness in the design tokens and layout primitives.

## Consequences

- New NestJS-backed UI work uses the shared UI package.
- Visual inconsistency is temporary and tracked; each migrated page must remain accessible (WCAG 2.2 AA target).
