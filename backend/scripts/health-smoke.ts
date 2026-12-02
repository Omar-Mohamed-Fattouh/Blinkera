import 'reflect-metadata';
import { createBlinkeraApiApp } from '../src/bootstrap.js';

async function main() {
  const app = await createBlinkeraApiApp({ logger: false });
  await app.listen(3011);

  try {
    const healthResponse = await fetch('http://127.0.0.1:3011/health');
    const healthBody = await healthResponse.json() as { status?: string };
    if (healthResponse.status !== 200 || healthBody.status !== 'ok') {
      throw new Error(`Health check failed: ${healthResponse.status} ${JSON.stringify(healthBody)}`);
    }

    const meResponse = await fetch('http://127.0.0.1:3011/v1/me');
    if (meResponse.status !== 401 && meResponse.status !== 503) {
      throw new Error(`Expected /v1/me to reject anonymous callers, received ${meResponse.status}`);
    }

    const docsResponse = await fetch('http://127.0.0.1:3011/docs');
    if (docsResponse.status !== 200) {
      throw new Error(`OpenAPI UI failed: ${docsResponse.status}`);
    }

    console.info(JSON.stringify({
      level: 'info',
      event: 'api.health_smoke_passed',
      health: healthBody,
      meStatus: meResponse.status,
      docsStatus: docsResponse.status
    }));
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    level: 'error',
    event: 'api.health_smoke_failed',
    errorType: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : 'Unknown failure'
  }));
  process.exitCode = 1;
});
