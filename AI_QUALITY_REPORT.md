# Blinkera AI Quality Report

**Audit date:** 2026-12-02  
**Services:** Python NLP `http://127.0.0.1:8100` (`blinkera-nlp-category-v2`), adapters in `ai/src/project-analysis.ts`, domain deterministic analysis, proposal scoring in domain.

## Adapter inventory (verified from code + runtime)

| Adapter | Type | Validation | Honesty | Runtime this audit |
|---|---|---|---|---|
| `deterministic_dev` | Heuristic / labeled structured fallback | Domain builders + Zod on AI path | Explicitly labeled | Used on demo buyer project UI |
| `python_nlp` | Local TF-IDF + Logistic Regression + rule NLP | Pydantic response + TS Zod parse | Adapter field `python_nlp` | Health OK; 10 analyze calls executed |
| `openai` | Real model when `OPENAI_API_KEY` set | Zod; fallback to deterministic if missing/fail | Fallback labeled | **NOT_TESTABLE** (no key exercised) |

**Important:** Homepage copy still says only deterministic analyzer runs — **outdated** relative to live NLP service.

Raw scenario summary file: `screenshots/ai-nlp-scenarios.json`

---

## Controlled NLP scenarios (`POST /v1/analyze/project`)

Request shape: `{ name, objective, budget, deadline }`

| # | Scenario | Primary category | Confidence | Completeness | Requirement pack quality | Notes |
|---|---|---|---|---|---|---|
| 1 | Software SaaS doctor booking | `software-development` ✓ | **0.095** | 43 | Includes software + legal (ok) + **manufacturing/packaging/construction** ✗ | Low confidence; noisy pack |
| 2 | Ecommerce furniture | `digital-marketing` ~ | 0.068 | 57 | Marketing+logistics ok; **construction/recruitment/manufacturing** noise | Missed ecommerce/software primary |
| 3 | Clothing manufacturing | `manufacturing` ✓ | 0.079 | 71 | Manufacturing+packaging+logistics ok; construction/equipment weaker | Better than others |
| 4 | Cafe marketing | `digital-marketing` ✓ | 0.124 | 57 | Marketing ok; manufacturing/construction noise | |
| 5 | Hotel renovation | `construction` ✓ | 0.088 | 57 | Construction ok; software/manufacturing noise | |
| 6 | Accounting | `accounting` ✓ | 0.136 | 57 | Accounting ok; manufacturing/packaging noise | |
| 7 | Steel/aluminum sourcing | `raw-materials` ✓ | 0.078 | 57 | Raw materials ok; construction/manufacturing noise | |
| 8 | Warehousing/last-mile | `logistics` ✓ | 0.083 | 57 | Logistics ok; marketing/manufacturing noise | |
| 9 | GTM consulting | `consulting` ✓ | 0.123 | 29 | Consulting ok; manufacturing/construction noise | Low completeness |
| 10 | Vague “help with business” | `other` ✓ | 0.081 | **14** | Generic pack (other/consulting/…) | Correctly incomplete |

### Observed failure modes

1. **Always returns ~5 suggested requirements** even when unjustified → treats optional categories as needed.
2. **Category confidence chronically low** (~0.07–0.14) → ranking signals weak for ops.
3. **Physical categories over-suggested** (construction/manufacturing) into digital briefs.
4. **Ecommerce misclassified** toward marketing rather than software/ecommerce stack.
5. **Homepage honesty drift** vs actual NLP availability.
6. **Requirement `confidence` floored to ≥35** in Python NLP while model probability is ~0.08–0.12 — overstates certainty ([AI quality audit](46888dd1-3bd0-4045-a262-22135a51413e)).
7. **OpenAI path grafts deterministic `suggestedRequirements`** while `adapter: 'openai'` — multi-need pack is heuristics mislabeled as model output (same source).
8. Clarification is **ops-authored / heuristic questions**, not a generative clarification chat — do not market as AI Q&A.
### Positive behaviors

1. Primary category often directionally correct for clear industry language.
2. Vague input gets low completeness + `other`.
3. Adapter identity is labeled; schema validates.
4. OpenAI missing key falls back with explicit message (code path).

---

## In-app analysis (buyer project)

- Project `Doctor appointment booking platform #51` showed analysis labeled **`deterministic_dev`** (demo seed path), with confirmed facts from brief and pending suggestions for ops.
- Multi-requirement pack present (software, UI/UX, digital marketing, legal) — closer to vision than noisy NLP packs above.

---

## Proposal evaluation AI

- Deterministic proposal scoring/ranking exists (`packages/domain`, `database/src/proposal-ranking.ts`) with unit tests.
- Not a generative “best provider” claim; ops shortlist remains human.
- **Do not** market as live LLM evaluation unless adapter is OpenAI and labeled.

---

## Recommendations (priority)

1. **Retrain + constrain** requirement pack generation (max relevant; confidence threshold; disallow unrelated physical categories for software briefs).
2. Fix ecommerce/software dual classification.
3. Update marketing/home AI honesty to reflect active adapter (`python_nlp` / `openai` / deterministic).
4. Add golden-set regression tests for the 10 scenarios above in CI (NLP optional job).
5. Keep human approval gates; never auto-award.

---

## What was not claimed

- No invented OpenAI outputs.
- No claim that NLP equals production-grade LLM understanding.
- No claim of WCAG or Lighthouse AI scores.
