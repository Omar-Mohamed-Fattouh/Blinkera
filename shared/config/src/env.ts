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
  EMAIL_DELIVERY: z.enum(['outbox', 'resend', 'mailtrap', 'smtp', 'unconfigured']),
  /** Required when EMAIL_DELIVERY=resend. From https://resend.com/api-keys */
  RESEND_API_KEY: z.string().min(1).optional(),
  /** Optional when EMAIL_DELIVERY=mailtrap uses the HTTP API. From https://mailtrap.io/api-tokens */
  MAILTRAP_API_KEY: z.string().min(1).optional(),
  /** Prefer sandbox testing inbox (no custom domain). Default true when unset. */
  MAILTRAP_USE_SANDBOX: z.enum(['true', 'false']).optional(),
  /** Numeric Email Testing inbox id (required for API sandbox when SMTP is not set). */
  MAILTRAP_SANDBOX_INBOX_ID: z.string().regex(/^\d+$/).optional(),
  /** Mailtrap Email Testing SMTP (preferred for local OTP without a domain). */
  MAILTRAP_SMTP_HOST: z.string().min(1).optional(),
  MAILTRAP_SMTP_PORT: z.string().regex(/^\d+$/).optional(),
  MAILTRAP_SMTP_USER: z.string().min(1).optional(),
  MAILTRAP_SMTP_PASS: z.string().min(1).optional(),
  /**
   * Free real-inbox path (no paid domain): Gmail App Password via nodemailer.
   * https://myaccount.google.com/apppasswords — requires 2-Step Verification.
   */
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.string().regex(/^\d+$/).optional(),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
  /** Optional From header, e.g. `Blinkera <you@gmail.com>`. */
  EMAIL_FROM: z.string().min(3).max(254).optional()
});

export type AuthEnvironment = z.infer<typeof authEnvironmentSchema>;

/** The Google OAuth client ID is public. ID-token sign-in does not require a client secret. */
export function parseGoogleClientId(environment: Readonly<Record<string, string | undefined>>): string | null {
  const value = environment.GOOGLE_CLIENT_ID?.trim();
  if (!value) return null;
  if (!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value)) {
    throw new Error('GOOGLE_CLIENT_ID must be a valid Google OAuth client ID.');
  }
  return value;
}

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
    EMAIL_DELIVERY: environment.EMAIL_DELIVERY,
    RESEND_API_KEY: environment.RESEND_API_KEY || undefined,
    MAILTRAP_API_KEY: environment.MAILTRAP_API_KEY || undefined,
    MAILTRAP_USE_SANDBOX: environment.MAILTRAP_USE_SANDBOX || undefined,
    MAILTRAP_SANDBOX_INBOX_ID: environment.MAILTRAP_SANDBOX_INBOX_ID || undefined,
    MAILTRAP_SMTP_HOST: environment.MAILTRAP_SMTP_HOST || undefined,
    MAILTRAP_SMTP_PORT: environment.MAILTRAP_SMTP_PORT || undefined,
    MAILTRAP_SMTP_USER: environment.MAILTRAP_SMTP_USER || undefined,
    MAILTRAP_SMTP_PASS: environment.MAILTRAP_SMTP_PASS || undefined,
    SMTP_HOST: environment.SMTP_HOST || undefined,
    SMTP_PORT: environment.SMTP_PORT || undefined,
    SMTP_USER: environment.SMTP_USER || undefined,
    SMTP_PASS: environment.SMTP_PASS || undefined,
    EMAIL_FROM: environment.EMAIL_FROM || undefined
  });
  if (!parsed.success) {
    return { status: 'invalid' };
  }
  const hasMailtrapSmtp = Boolean(
    parsed.data.MAILTRAP_SMTP_USER?.trim() && parsed.data.MAILTRAP_SMTP_PASS?.trim()
  );
  const hasGenericSmtp = Boolean(
    parsed.data.SMTP_USER?.trim() && parsed.data.SMTP_PASS?.trim()
  );
  // Respect explicit mailtrap/resend/smtp. Only upgrade stale outbox→resend when a Resend
  // key is present and Mailtrap/SMTP is not the intended delivery mode.
  const values =
    parsed.data.EMAIL_DELIVERY === 'outbox'
    && parsed.data.RESEND_API_KEY
    && !parsed.data.MAILTRAP_API_KEY
    && !hasMailtrapSmtp
    && !hasGenericSmtp
      ? { ...parsed.data, EMAIL_DELIVERY: 'resend' as const }
      : parsed.data;
  if (environment.NODE_ENV === 'production' && values.EMAIL_DELIVERY === 'outbox') {
    return { status: 'invalid' };
  }
  if (environment.NODE_ENV === 'production' && values.BETTER_AUTH_SECRET === localAuthSecretExample) {
    return { status: 'invalid' };
  }
  if (values.EMAIL_DELIVERY === 'resend' && !values.RESEND_API_KEY) {
    return { status: 'invalid' };
  }
  if (values.EMAIL_DELIVERY === 'smtp' && !hasGenericSmtp) {
    return { status: 'invalid' };
  }
  const mailtrapHasApi = Boolean(values.MAILTRAP_API_KEY?.trim());
  const mailtrapHasSmtp = Boolean(
    values.MAILTRAP_SMTP_USER?.trim() && values.MAILTRAP_SMTP_PASS?.trim()
  );
  if (values.EMAIL_DELIVERY === 'mailtrap' && !mailtrapHasApi && !mailtrapHasSmtp) {
    return { status: 'invalid' };
  }
  const mailtrapSandbox = values.MAILTRAP_USE_SANDBOX !== 'false';
  // API sandbox needs an inbox id; SMTP credentials already target a specific inbox.
  if (
    values.EMAIL_DELIVERY === 'mailtrap'
    && mailtrapSandbox
    && !mailtrapHasSmtp
    && !values.MAILTRAP_SANDBOX_INBOX_ID
  ) {
    return { status: 'invalid' };
  }

  return { status: 'configured', values };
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

const stripeEnvironmentSchema = z.object({
  STRIPE_SECRET_KEY: z.string().min(1).optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
  /** TEST_MODE | LIVE_NOT_CONFIGURED | LIVE_READY | LIVE_DISABLED */
  BLINKERA_STRIPE_LIVE_READINESS: z
    .enum(['TEST_MODE', 'LIVE_NOT_CONFIGURED', 'LIVE_READY', 'LIVE_DISABLED'])
    .default('LIVE_NOT_CONFIGURED'),
  BLINKERA_PUBLIC_APP_URL: z.string().url().optional()
});

export type StripeEnvironment = z.infer<typeof stripeEnvironmentSchema>;

export function readStripeEnvironment(
  environment: Readonly<Record<string, string | undefined>> = process.env
): StripeEnvironment {
  const parsed = stripeEnvironmentSchema.safeParse({
    STRIPE_SECRET_KEY: environment.STRIPE_SECRET_KEY || undefined,
    STRIPE_PUBLISHABLE_KEY: environment.STRIPE_PUBLISHABLE_KEY || undefined,
    STRIPE_WEBHOOK_SECRET: environment.STRIPE_WEBHOOK_SECRET || undefined,
    BLINKERA_STRIPE_LIVE_READINESS: environment.BLINKERA_STRIPE_LIVE_READINESS || 'LIVE_NOT_CONFIGURED',
    BLINKERA_PUBLIC_APP_URL: environment.BLINKERA_PUBLIC_APP_URL || environment.BETTER_AUTH_URL || undefined
  });
  if (!parsed.success) {
    return {
      BLINKERA_STRIPE_LIVE_READINESS: 'LIVE_NOT_CONFIGURED'
    };
  }
  return parsed.data;
}

/** Stripe Test Mode is usable when a sk_test key is present. Live never auto-enables. */
export function stripeTestModeConfigured(
  environment: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  const env = readStripeEnvironment(environment);
  const key = env.STRIPE_SECRET_KEY?.trim() ?? '';
  return key.startsWith('sk_test_');
}

export function stripeLiveChargesAllowed(
  environment: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  const env = readStripeEnvironment(environment);
  const key = env.STRIPE_SECRET_KEY?.trim() ?? '';
  return (
    env.BLINKERA_STRIPE_LIVE_READINESS === 'LIVE_READY'
    && key.startsWith('sk_live_')
    && Boolean(env.STRIPE_WEBHOOK_SECRET?.trim())
  );
}

export function resolveStripeOperationalMode(
  environment: Readonly<Record<string, string | undefined>> = process.env
): 'test' | 'live' | 'disabled' {
  if (stripeLiveChargesAllowed(environment)) {
    return 'live';
  }
  if (stripeTestModeConfigured(environment)) {
    return 'test';
  }
  return 'disabled';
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
