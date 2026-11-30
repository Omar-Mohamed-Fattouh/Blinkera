# AI System Audit

## Bottom line

**Blinkera does not currently run a live AI model for marketplace decisions.**  
What exists is a **deterministic development analyzer** plus a **static prompt registry** and a schema enum that *reserves* an `openai` adapter.

Claiming “AI-powered” without labeling the current adapter as non-model would be a product integrity failure. The UI currently discloses this correctly on project analysis.

## Inventory of AI-related artifacts

| Artifact | Path | Role | Status |
|---|---|---|---|
| Deterministic analyzer | `packages/domain/src/project-analysis.ts` → `buildDeterministicProjectAnalysis` | Heuristic completeness, keyword category guess, missing/question/risk items | **IMPLEMENTED** (non-AI) |
| Persistence | `packages/database/src/analysis.ts` | Stores analysis + items; adapter field | **IMPLEMENTED** |
| Adapter enum | `analysisAdapters = ['deterministic_dev','openai']` | Allows future OpenAI | **PARTIAL** (openai unused) |
| Prompt registry | `apps/web/src/lib/prompt-registry.ts` | Static metadata for requirement-draft prompt | **PLACEHOLDER** (no model call) |
| Requirement draft builder | `packages/domain/src/requirements.ts` → `buildRequirementDraft` | Deterministic structuring | **IMPLEMENTED** (non-AI) |
| Env key | `OPENAI_API_KEY=` in `.env.example` | Integration placeholder | **NOT_STARTED** |
| Proposal scoring AI | — | — | **NOT_STARTED** |
| Matching AI | — | Matching is deterministic category rules | **N/A / deterministic** |
| Agent orchestration / tools | — | — | **NOT_STARTED** |
| Token usage ledger | — | — | **NOT_STARTED** |

## Capability matrix

| Capability | Status | Evidence |
|---|---|---|
| 1. Project understanding | MOCKED/PARTIAL | Deterministic field echo + heuristics |
| 2. Requirements extraction | PARTIAL | RequirementStudio + draft schema |
| 3. Missing-information detection | PARTIAL | Missing budget/deadline items |
| 4. Clarification generation | PARTIAL | Question items; no multi-turn agent |
| 5. Project classification | PARTIAL | Token overlap on category labels |
| 6. Project brief generation | PARTIAL | Opportunity public brief builder (deterministic) |
| 7. Provider matching assistance | NOT_STARTED as AI | `evaluateProviderEligibility` only |
| 8. Proposal analysis | NOT_STARTED | |
| 9. Proposal comparison | NOT_STARTED | |
| 10. Risk assessment | PARTIAL | Static risk if no draft attached |
| 11. Negotiation assistance | NOT_STARTED | |
| 12. Operations assistance | NOT_STARTED | |

## Hallucination / inventing facts

Deterministic analyzer **confirms only provided fields** and labels suggestions/questions for human decision (`confirmed` vs `suggested`/`question`/`risk`). Summary string states it is not a live model.  

**Risk if OpenAI is wired without Zod validation + human approval:** inventing suppliers, prices, or awards. Currently mitigated by absence of model calls.

## Tenant isolation of AI context

No cross-tenant model context exists (no model). Future OpenAI calls must scope prompts to the authorizing org’s project only — not implemented.

## Observability / cost / retries

| Concern | Status |
|---|---|
| Prompt versioning in DB | NOT_STARTED (registry is code constant) |
| Structured output validation for LLM | NOT_STARTED |
| Retries/timeouts for providers | NOT_STARTED |
| Cost/token metering | NOT_STARTED |
| Human approval before publish/award | **PRESENT** for analysis items and opportunity publish; award path absent |

## Multi-provider architecture

Adapter string on `project_analyses` is the right seam. No provider SDK abstraction package yet. Do not couple domain rules to OpenAI SDK when adding live AI.

## Verdict

AI score reflects reality: **architecture is AI-ready in naming only**. Runtime intelligence today is **rules + heuristics**. Next honest step: keep deterministic scoring for proposals, then add a labeled model adapter with validated JSON and mandatory human approval — never auto-award.
