import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseApiEnvironment } from '@blinkera/config/env';
import { safeErrorLog } from '@blinkera/config/safe-error';
import { createBlinkeraApiApp } from './bootstrap.js';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../..');
for (const relative of ['.env', 'backend/.env', 'frontend/.env', 'frontend/.env.local']) {
  loadEnv({ path: resolve(repoRoot, relative), override: false });
}

async function bootstrap() {
  const { API_PORT } = parseApiEnvironment(process.env);
  const app = await createBlinkeraApiApp();
  await app.listen(API_PORT);
}

bootstrap().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'api.bootstrap_failed',
    ...(error instanceof Error
      ? safeErrorLog(error)
      : { errorType: 'UnknownError', message: 'Unknown bootstrap failure' })
  }));
  process.exitCode = 1;
});
