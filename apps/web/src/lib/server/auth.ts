import 'server-only';
import { nextCookies } from 'better-auth/next-js';
import { createBlinkeraAuth } from '@blinkera/auth';
import { parseAuthEnvironment, parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';

type BlinkeraAuth = ReturnType<typeof createBlinkeraAuth>;

const globalForAuth = globalThis as typeof globalThis & {
  blinkeraAuth?: BlinkeraAuth;
};

export function getAuth(): BlinkeraAuth {
  if (!globalForAuth.blinkeraAuth) {
    const authEnvironment = parseAuthEnvironment(process.env);
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    globalForAuth.blinkeraAuth = createBlinkeraAuth({
      db: database,
      baseURL: authEnvironment.BETTER_AUTH_URL,
      secret: authEnvironment.BETTER_AUTH_SECRET,
      emailDelivery: authEnvironment.EMAIL_DELIVERY,
      plugins: [nextCookies()]
    });
  }

  return globalForAuth.blinkeraAuth;
}
