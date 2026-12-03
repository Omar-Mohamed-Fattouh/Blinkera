# Blinkera Next Actions

Precise resume point. **Updated:** 2026-12-03 (MDB-014/024/025/026/027 batch)

## Just finished
- **MDB-014** Empty shortlist / all-rejected recovery (ops + buyer UX)
- **MDB-024** Provider delist withdraws open proposals/matches + buyer `proposal_withdrawn` notify
- **MDB-025** Last-owner guard + ownership transfer on `/account`
- **MDB-026** Nest provider profile GET/save/transition (Nest-first + BFF fallback)
- **MDB-027** Mid-flight transaction cancel cancels open milestones
- **MDB-020** Platform staff role writes on `/admin/platform` (taxonomy still seed-only)

## Do now (unblocked)

1. Apply migrations `0030_proposal_expiry` + `0031_proposal_withdrawn_notification` when local Postgres is up
2. Residual Nest BFF: **CFM domains** (conversations/support/finance writes)
3. Optional: localized category catalog labels; re-run demo seed
4. **MDB-022** hydration re-verify EN+AR dashboards

## Blocked

- MDB-090 Paymob · MDB-091 email · MDB-092 S3

## Resume commands

```powershell
cd "c:\Users\Omar Fattouh\Desktop\Blinkera"
pnpm --filter @blinkera/database run db:migrate
pnpm --filter @blinkera/api exec vitest run src/providers src/health
pnpm exec vitest run tests/provider-delist.integration.test.ts tests/membership.integration.test.ts tests/cfm-support-payments.test.ts
# Restart Nest so new routes load:
# API_PORT=3001 pnpm --filter @blinkera/api run start
```

## Source of truth
- `BLINKERA_MASTER_EXECUTION.md` · `BLINKERA_MASTER_DEVELOPMENT_BACKLOG.md` · `BLINKERA_EXECUTION_LOG.md`
