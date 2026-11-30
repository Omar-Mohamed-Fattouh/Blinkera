---
name: Continue Blinkera Project
description: "Inspect progress, verify the previous phase, and implement the next incomplete Blinkera phase."
argument-hint: "Optional constraint or priority for this implementation cycle"
agent: agent
---

# Continue Blinkera Engineering Loop

Continue Blinkera using the [master engineering directive](../../docs/prompts/blinkera-master-engineering-directive.md), [AGENTS.md](../../AGENTS.md), and architecture decisions in [DECISIONS.md](../../docs/architecture/DECISIONS.md).

First inspect implementation and progress:

- [PROJECT_STATUS.md](../../docs/progress/PROJECT_STATUS.md)
- [NEXT_TASKS.md](../../docs/progress/NEXT_TASKS.md)
- [IMPLEMENTATION_LOG.md](../../docs/progress/IMPLEMENTATION_LOG.md)
- [REQUIREMENTS_CHECKLIST.md](../../docs/progress/REQUIREMENTS_CHECKLIST.md)

Verify the previous phase acceptance criteria and fix outstanding issues before moving forward.

Then implement the next incomplete phase as a complete vertical slice. Prefer NestJS API ownership for new business-critical logic (ADR 0004). Keep Drizzle (ADR 0005) and Better Auth (ADR 0007). Do not duplicate existing verified behavior.

Run lint, typecheck, relevant tests, and builds for affected apps. Update PROJECT_STATUS, NEXT_TASKS, IMPLEMENTATION_LOG, and the requirements checklist with actual results.

Never claim a feature, integration, or phase complete unless implemented and verified. If an external service is unavailable, document the blocker and leave an explicit integration boundary.

## Cycle request

Continue with the next implementation phase.

First inspect the current implementation and progress documentation.

Verify that all previous phase acceptance criteria pass.
Fix any outstanding issues before proceeding.

Implement the next phase as complete vertical slices.
Run the relevant quality gates and update documentation.

Do not duplicate existing work.
Do not skip tests.
Do not claim unverified completion.

${input:priority:Optional priority or constraint for this cycle}
