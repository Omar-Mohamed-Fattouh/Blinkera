# Blinkera Playwright smokes (MPP-13 / BL-012)

## Run

1. Start the web app (`pnpm --filter @blinkera/web dev` or production start).
2. Install browsers once: `pnpm exec playwright install chromium`
3. Public smokes:

```bash
pnpm exec playwright test
```

## Auth-gated discovery smoke

Set seeded buyer credentials (demo marketplace seed uses `buyer1@demo.blinkera.local` / `DemoBuyerLocal1!`):

```bash
$env:BLINKERA_E2E_BUYER_EMAIL='buyer1@demo.blinkera.local'
$env:BLINKERA_E2E_BUYER_PASSWORD='DemoBuyerLocal1!'
pnpm exec playwright test e2e/smoke/discovery-approve.spec.ts
```

Optional base URL override: `BLINKERA_E2E_BASE_URL=http://127.0.0.1:3000`

## Honesty

These smokes verify route reachability and basic buyer discovery entry. They do not claim production AI quality or payment success.
