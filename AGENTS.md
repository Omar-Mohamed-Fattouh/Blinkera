# AGENTS.md

Blinkera is an AI-powered managed B2B marketplace and business brokerage platform.

## Progress sources of truth

- [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) — persistent execution plan and progress
- [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) — target architecture
- Supporting ADRs: [docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md)

Use the master execution file at the start of every session. Do not create competing roadmaps.

## Engineering loop

PLAN → INSPECT → IMPLEMENT → TEST → VERIFY → REVIEW → DOCUMENT → NEXT TASK.

Work in complete, verifiable vertical slices. Do not generate decorative pages or claim features that lack working, tested behavior. Update the master execution file after each cycle. Run relevant quality gates before marking work complete.

## Project guardrails

- Strict TypeScript; separate UI, domain, and infrastructure.
- Four architectural directories: `frontend/`, `backend/`, `ai/`, `database/`.
- Shared libraries may live under `packages/` (`auth`, `config`, `contracts`, `domain`, `worker`).
- Validate untrusted input at every server boundary.
- Enforce authentication, authorization, and tenant isolation on the server.
- Target topology: Next.js web + NestJS API + worker. Persist with Drizzle. Identity via Better Auth.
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
