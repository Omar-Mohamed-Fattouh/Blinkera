# AGENTS.md

Blinkera is an AI-powered managed B2B marketplace and business brokerage platform.

**Single documentation source of truth:** [BLINKERA.md](BLINKERA.md)

Do not create competing markdown roadmaps, audits, or ADRs as separate files. Update `BLINKERA.md` only.

## Engineering loop

PLAN → INSPECT → IMPLEMENT → TEST → VERIFY → REVIEW → DOCUMENT → NEXT TASK.

Work in complete, verifiable vertical slices. Do not generate decorative pages or claim features that lack working, tested behavior. Run relevant quality gates before marking work complete.

## Project guardrails

- Strict TypeScript; separate UI, domain, and infrastructure.
- Four product directories: `frontend/`, `backend/`, `ai/`, `database/`.
- Cross-cutting libraries live under `shared/` (`auth`, `config`, `contracts`, `domain`, `worker`) — not “another backend”.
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
