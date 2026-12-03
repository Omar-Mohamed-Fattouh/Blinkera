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
  // Recreate if delivery mode or DB URL changed (dev .env flips).
  const configuredMode = process.env.EMAIL_DELIVERY?.trim();
  const configuredDatabaseUrl = process.env.DATABASE_URL?.trim();
  const cached = globalForAuth.blinkeraAuth as
    | { __emailDelivery?: string; __databaseUrl?: string }
    | undefined;
  if (
    globalForAuth.blinkeraAuth &&
    ((configuredMode && cached?.__emailDelivery && cached.__emailDelivery !== configuredMode) ||
      (configuredDatabaseUrl && cached?.__databaseUrl && cached.__databaseUrl !== configuredDatabaseUrl))
  ) {
    globalForAuth.blinkeraAuth = undefined;
  }

  if (!globalForAuth.blinkeraAuth) {
    const authEnvironment = parseAuthEnvironment(process.env);
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const emailDelivery = authEnvironment.EMAIL_DELIVERY;
    const mailtrapSandbox = authEnvironment.MAILTRAP_USE_SANDBOX !== 'false';
    const sandboxInboxRaw = authEnvironment.MAILTRAP_SANDBOX_INBOX_ID?.trim();
    const mailtrapSandboxInboxId = sandboxInboxRaw ? Number(sandboxInboxRaw) : null;
    const mailtrapSmtpPortRaw = authEnvironment.MAILTRAP_SMTP_PORT?.trim();
    const mailtrapSmtpPort = mailtrapSmtpPortRaw ? Number(mailtrapSmtpPortRaw) : null;
    const smtpPortRaw = authEnvironment.SMTP_PORT?.trim();
    const smtpPort = smtpPortRaw ? Number(smtpPortRaw) : null;

    const auth = createBlinkeraAuth({
      db: database,
      baseURL: authEnvironment.BETTER_AUTH_URL,
      secret: authEnvironment.BETTER_AUTH_SECRET,
      emailDelivery,
      resendApiKey: authEnvironment.RESEND_API_KEY || process.env.RESEND_API_KEY || null,
      mailtrapApiKey: authEnvironment.MAILTRAP_API_KEY || process.env.MAILTRAP_API_KEY || null,
      mailtrapSandbox,
      mailtrapSandboxInboxId,
      mailtrapSmtpHost: authEnvironment.MAILTRAP_SMTP_HOST || process.env.MAILTRAP_SMTP_HOST || null,
      mailtrapSmtpPort,
      mailtrapSmtpUser: authEnvironment.MAILTRAP_SMTP_USER || process.env.MAILTRAP_SMTP_USER || null,
      mailtrapSmtpPass: authEnvironment.MAILTRAP_SMTP_PASS || process.env.MAILTRAP_SMTP_PASS || null,
      smtpHost: authEnvironment.SMTP_HOST || process.env.SMTP_HOST || null,
      smtpPort,
      smtpUser: authEnvironment.SMTP_USER || process.env.SMTP_USER || null,
      smtpPass: authEnvironment.SMTP_PASS || process.env.SMTP_PASS || null,
      emailFrom: authEnvironment.EMAIL_FROM || process.env.EMAIL_FROM || null,
      plugins: [nextCookies()]
    });
    (auth as { __emailDelivery?: string; __databaseUrl?: string }).__emailDelivery = emailDelivery;
    (auth as { __emailDelivery?: string; __databaseUrl?: string }).__databaseUrl =
      configuredDatabaseUrl ?? parseDatabaseEnvironment(process.env).DATABASE_URL;
    globalForAuth.blinkeraAuth = auth;
  }

  return globalForAuth.blinkeraAuth;
}
