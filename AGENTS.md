# AGENTS.md

Blinkera is an AI-powered managed B2B marketplace and business brokerage platform. The product and engineering authority is the [master directive](docs/prompts/blinkera-master-engineering-directive.md). Stack deviations from the directive text are recorded in [architecture decisions](docs/architecture/DECISIONS.md).

## Progress sources of truth

- [PROJECT_STATUS.md](docs/progress/PROJECT_STATUS.md)
- [NEXT_TASKS.md](docs/progress/NEXT_TASKS.md)
- [IMPLEMENTATION_LOG.md](docs/progress/IMPLEMENTATION_LOG.md)
- [REQUIREMENTS_CHECKLIST.md](docs/progress/REQUIREMENTS_CHECKLIST.md)
- Legacy cycle notes: [roadmap.md](docs/progress/roadmap.md)

Use the [continue-project prompt](.github/prompts/continue-project.prompt.md) to resume the next incomplete phase.

## Engineering loop

PLAN → INSPECT → IMPLEMENT → TEST → VERIFY → REVIEW → DOCUMENT → NEXT TASK.

Work in complete, verifiable vertical slices. Do not generate decorative pages or claim features that lack working, tested behavior. Update progress docs after each cycle. Run relevant quality gates before marking work complete.

## Project guardrails

- Strict TypeScript; separate UI, domain, and infrastructure.
- Validate untrusted input at every server boundary.
- Enforce authentication, authorization, and tenant isolation on the server.
- Target topology: Next.js web + NestJS API + worker (ADR 0004). Persist with Drizzle (ADR 0005). Identity via Better Auth (ADR 0007).
- Keep prompts versioned; validate AI outputs; require approval before publishing or awarding.
- Never label deterministic/demo behavior as AI, production data, or a completed integration.
- Never commit credentials or hide errors behind success-shaped fallbacks.
- Preserve existing verified slices; migrate them deliberately.
- Decimal-safe money only; no fake payment success; no escrow claims without licensed arrangements.

## Quality gates

- Focused tests for each changed business rule or endpoint.
- Full test suite and production builds for affected apps before completing a phase.
- Lint and typecheck when available.
- Document unavailable infrastructure as blockers; never report them as passing.
