import { z } from 'zod';

const databaseEnvironmentSchema = z.object({
  DATABASE_URL: z.string().url().refine(
    (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
    'DATABASE_URL must use the PostgreSQL protocol.'
  )
});

const workerEnvironmentSchema = databaseEnvironmentSchema.extend({
  REDIS_URL: z.string().url().refine(
    (value) => value.startsWith('redis://') || value.startsWith('rediss://'),
    'REDIS_URL must use the Redis protocol.'
  )
});

export function parseDatabaseEnvironment(environment: Readonly<Record<string, string | undefined>>) {
  const parsed = databaseEnvironmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  return parsed.data;
}

export function parseWorkerEnvironment(environment: Readonly<Record<string, string | undefined>>) {
  const parsed = workerEnvironmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error('DATABASE_URL and REDIS_URL must be valid PostgreSQL and Redis connection URLs.');
  }
  return parsed.data;
}

export const localAuthSecretExample = 'blinkera-local-dev-auth-secret-change-before-deploy';

const authEnvironmentSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url().refine(
    (value) => value.startsWith('http://') || value.startsWith('https://'),
    'BETTER_AUTH_URL must use HTTP or HTTPS.'
  ),
  EMAIL_DELIVERY: z.enum(['outbox', 'unconfigured'])
});

export type AuthEnvironment = z.infer<typeof authEnvironmentSchema>;

const authEnvironmentKeys = ['BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'EMAIL_DELIVERY'] as const;

export function readAuthEnvironment(
  environment: Readonly<Record<string, string | undefined>>
): { status: 'disabled' } | { status: 'invalid' } | { status: 'configured'; values: AuthEnvironment } {
  const anyAuthValue = authEnvironmentKeys.some((key) => Boolean(environment[key]));
  if (!anyAuthValue) {
    return { status: 'disabled' };
  }

  const parsed = authEnvironmentSchema.safeParse({
    BETTER_AUTH_SECRET: environment.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: environment.BETTER_AUTH_URL,
    EMAIL_DELIVERY: environment.EMAIL_DELIVERY
  });
  if (!parsed.success) {
    return { status: 'invalid' };
  }
  if (environment.NODE_ENV === 'production' && parsed.data.EMAIL_DELIVERY === 'outbox') {
    return { status: 'invalid' };
  }
  if (environment.NODE_ENV === 'production' && parsed.data.BETTER_AUTH_SECRET === localAuthSecretExample) {
    return { status: 'invalid' };
  }

  return { status: 'configured', values: parsed.data };
}

export function parseAuthEnvironment(environment: Readonly<Record<string, string | undefined>>) {
  const parsed = readAuthEnvironment(environment);
  if (parsed.status !== 'configured') {
    throw new Error('Authentication environment variables are missing or invalid.');
  }
  return parsed.values;
}

const apiEnvironmentSchema = z.object({
  API_PORT: z.coerce.number().int().positive().default(3001)
});

export type ApiEnvironment = z.infer<typeof apiEnvironmentSchema>;

export function parseApiEnvironment(environment: Readonly<Record<string, string | undefined>>): ApiEnvironment {
  const parsed = apiEnvironmentSchema.safeParse({
    API_PORT: environment.API_PORT ?? '3001'
  });
  if (!parsed.success) {
    throw new Error('API_PORT must be a positive integer.');
  }
  return parsed.data;
}

/**
 * Base URL the Next.js web uses to call Nest for migrated marketplace reads.
 * Defaults to local Nest when unset (`http://127.0.0.1:${API_PORT}`).
 * Set to empty string to force interim BFF-only mode.
 */
export function readMarketplaceApiBaseUrl(
  environment: Readonly<Record<string, string | undefined>> = process.env
): string | null {
  if (environment.BLINKERA_API_BASE_URL === '') {
    return null;
  }
  const explicit = environment.BLINKERA_API_BASE_URL?.trim();
  if (explicit) {
    try {
      const url = new URL(explicit);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return null;
      }
      return url.origin;
    } catch {
      return null;
    }
  }
  const port = parseApiEnvironment(environment).API_PORT;
  return `http://127.0.0.1:${port}`;
}

export function readApiRuntimeEnvironment(environment: Readonly<Record<string, string | undefined>>) {
  return {
    api: parseApiEnvironment(environment),
    database: (() => {
      const parsed = databaseEnvironmentSchema.safeParse(environment);
      return parsed.success ? ({ status: 'configured' as const, values: parsed.data }) : ({ status: 'missing' as const });
    })(),
    auth: readAuthEnvironment(environment)
  };
}

export function devEmailOutboxEnabled(environment: Readonly<Record<string, string | undefined>>): boolean {
  return environment.NODE_ENV !== 'production' && environment.BLINKERA_DEV_EMAIL_OUTBOX === 'true';
}

/**
 * Sandbox payment confirmation / webhook processing.
 * Never enabled in production. Requires an explicit opt-in flag in non-production.
 */
export function sandboxPaymentConfirmEnabled(
  environment: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  return environment.NODE_ENV !== 'production' && environment.BLINKERA_SANDBOX_AUTO_CONFIRM === 'true';
}

export function getRedisConnectionOptions(redisUrl: string) {
  const url = new URL(redisUrl);
  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
    throw new Error('REDIS_URL must use the Redis protocol.');
  }

  const database = url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0;
  if (!Number.isSafeInteger(database) || database < 0) {
    throw new Error('REDIS_URL must contain a non-negative integer database index.');
  }

  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    db: database,
    ...(url.protocol === 'rediss:' ? { tls: {} } : {})
  };
}
