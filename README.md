# Blinkera

AI-powered business solutions and provider sourcing platform. A customer explains a goal in plain language; Blinkera identifies multi-category needs, Operations reviews, providers propose per need, and humans make commercial decisions.

This repository is under active implementation — **not production-ready**.

Progress: [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) · [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) · [Product vision](docs/product/BLINKERA_PRODUCT_VISION.md)

## Architecture

```text
frontend/   Next.js UI (public + buyer/provider/ops workspaces; interim BFF)
backend/    NestJS API (session boundary + modules as they migrate)
ai/         Adapters + Python NLP/ML service (`ai/python`)
database/   Drizzle schema, migrations, repositories
packages/   auth, config, contracts, domain, worker
```

## What works today

- Better Auth, organizations (`customer` / `provider` / `platform`)
- Buyer project intake + analysis (`deterministic_dev` / `python_nlp` / OpenAI-when-keyed)
- **Requirements** extracted into `project_requirements` (multi-need model)
- Ops can prepare **one opportunity per requirement** (not one post for the whole world)
- Proposals, scoring, shortlist, recommendations, agreements, commission ledger records
- Local staff (`pnpm db:seed-platform-owner`): Ops Admin `ops@blinkera.local` / `BlinkeraOpsLocal1!` · CEO `ceo@blinkera.local` / `BlinkeraCeoLocal1!`
- Demo marketplace volume: `pnpm db:seed-demo-marketplace` → 50 buyers / 100 projects / 80 providers / competing scored proposals (labeled demo data)
- Ops can add/edit/reject/clarify requirements on `/admin`; buyers answer on `/clarifications`; recommendations are grouped by category/need

Honest gaps: Nest domain migration, clarification chat, payment/escrow, production email.

## Local development

```powershell
Copy-Item .env.example .env
pnpm install
docker compose up -d
pnpm run db:migrate
pnpm run db:seed
pnpm run db:seed-platform-owner
pnpm run dev
```

Optional NLP: `pnpm nlp:train` then `pnpm nlp:dev` with `BLINKERA_AI_PROVIDER=python_nlp`.

## Quality checks

```powershell
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build
```
