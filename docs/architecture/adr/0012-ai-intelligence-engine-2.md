# ADR 0012 — AI Intelligence Engine 2.0 foundations

## Status

Accepted — 2026-12-02

## Context

Blinkera’s only live AI/ML path today is **project analysis** (`deterministic_dev` | optional OpenAI | optional Python NLP). Provider matching, proposal scoring/ranking, provider “AI” recommendations, proposal assistant, and CEO metrics are deterministic or SQL — correctly labeled, but insufficient for guided Business Discovery → Blueprint → requirement intelligence.

`SYSTEM_DESIGN.md` requires AI to stay advisory, versioned, usage-tracked, and unable to mutate commercial state without humans.

## Decision

1. **Keep** `@blinkera/ai` as the AI boundary. Extend it with orchestrator entry points; do not scatter prompts in the frontend.
2. **Preserve** labeled deterministic cores as baselines/fallbacks for discovery, blueprint, analysis, scoring, and matching eligibility.
3. **First vertical slice:** idea → guided discovery turn → structured answers → Business Blueprint (facts vs assumptions) → requirement suggestions → buyer review → existing ops analysis path.
4. **Defer** embeddings/pgvector hybrid matching, external research agent, multimodal OCR/voice, golden eval platform scale, and generative CEO forecasting until the discovery→blueprint slice is verified.
5. **Refuse** fabricating providers, prices, market statistics, or auto-publishing opportunities.
6. AI package **must not** write commercial decisions; database/backend persist after permission checks.

## Consequences

- New domain modules for discovery stages and blueprint schemas.
- Versioned prompt registry inside `ai/`.
- Optional persistence tables for discovery sessions and blueprint versions.
- Existing `/start` guided profile remains; intelligence slice adds server-backed discovery/blueprint without pretending localStorage is AI.
