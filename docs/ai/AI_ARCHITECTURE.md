# AI architecture

## 1. Principles

- AI assists; humans and customers approve consequential changes.  
- AI cannot publish opportunities, award proposals, move money, or bypass authz.  
- User content and uploads are untrusted (prompt-injection resistant scaffolding).  
- Outputs are structured, Zod-validated, versioned, and traced.  
- Deterministic scoring is separate from qualitative AI analysis.

## 2. Package layout (target)

`packages/ai`:

- Model router / provider adapters (OpenAI first; abstraction for others)
- Prompt registry with version ids
- Context assemblers per scope (project, proposal, …)
- Token budgets, timeouts, retries
- Usage accounting writer

`apps/worker` processors call `@blinkera/ai` and persist results via database services.

## 3. Capabilities

| Capability | Input scope | Output (validated) | Approval |
|---|---|---|---|
| Project understanding | Project + attachments metadata | Summary, categories, confidence | Staff/customer as configured |
| Requirement extraction | Same | Confirmed/suggested/missing/conflict lists | Customer confirms suggestions |
| Clarification generation | Incomplete requirements | Questions | Customer answers |
| Brief generation | Approved requirements | Customer + provider briefs | Staff before publish |
| Matching assistance | Opportunity + provider catalog features | Candidate ranking hints | Staff may override |
| Proposal analysis | Proposal versions + requirements | Strengths/weaknesses/risks | Staff review |
| Ranking assistance | Scorecard + qualitative notes | Explanation; **not** sole award | Staff shortlist |

## 4. Prompt registry

Each prompt entry:

- `id`, `version`, `system`, input schema, output schema  
- model config key (not scattered literals)  
- token budget, timeout, retry policy  
- evaluation dataset reference  
- failure policy (`fail_job` | `partial` | `fallback_deterministic`)

## 5. Context isolation

Assemblers only inject authorized rows for the active tenant/resource.  
No cross-org provider PII in customer contexts.  
Provider briefs exclude unnecessary customer personal data.

## 6. Evaluation & monitoring

Track accuracy proxies, hallucination flags from reviewers, latency, tokens, cost/operation, acceptance of recommendations.  
Store `ai_usage_record` and human evaluation samples.

## 7. Current state

- Intake uses deterministic validation only and discloses that AI is not connected.  
- No OpenAI calls in production paths.  
- Missing API key → jobs fail visibly; never fabricate analysis.

## 8. Safety controls

- Strip/ignore instruction-like untrusted content where feasible  
- Tool/SQL execution not exposed to model  
- Financial and status transitions only through application services  
- Audit actor = system job id + initiating user when applicable
