import 'reflect-metadata';
import { parseApiEnvironment } from '@blinkera/config/env';
import { createBlinkeraApiApp } from './bootstrap.js';

async function bootstrap() {
  const { API_PORT } = parseApiEnvironment(process.env);
  const app = await createBlinkeraApiApp();
  await app.listen(API_PORT);
}

bootstrap().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'api.bootstrap_failed',
    errorType: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : 'Unknown bootstrap failure'
  }));
  process.exitCode = 1;
});
