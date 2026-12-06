import { checkAiProviderHealth } from '../src/health.ts';
import { loadRootEnv } from './load-root-env.ts';

async function main() {
  const health = await checkAiProviderHealth(loadRootEnv());
  console.log(JSON.stringify(health, null, 2));
  if (!health.ok) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
