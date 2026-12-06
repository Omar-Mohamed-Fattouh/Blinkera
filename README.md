# Blinkera

AI-powered managed B2B marketplace and business brokerage platform.

This repository is under active implementation — **not production-ready**.

**All project documentation is in one file:** [BLINKERA.md](BLINKERA.md)

Agent rules: [AGENTS.md](AGENTS.md)

## Architecture

```text
frontend/   Next.js UI (public + buyer/provider/ops workspaces; interim BFF)
backend/    NestJS API (session boundary + modules as they migrate)
ai/         Adapters + Python NLP/ML service (`ai/python`)
database/   Drizzle schema, migrations, repositories
shared/     Cross-cutting libs: auth, config, contracts, domain, worker
```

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

Platform owner (local): open `/platform` as `Omar Fattouh` · `omar@blinkera.local` / `BlinkeraPlatform1!`.

Optional NLP: `pnpm nlp:train` then `pnpm nlp:dev` with `BLINKERA_AI_PROVIDER=python_nlp`.

## Quality checks

```powershell
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build
```
