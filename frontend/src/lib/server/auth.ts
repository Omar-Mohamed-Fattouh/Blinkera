import 'server-only';
import { nextCookies } from 'better-auth/next-js';
import { createBlinkeraAuth } from '@blinkera/auth';
import { parseAuthEnvironment, parseDatabaseEnvironment, parseGoogleClientId } from '@blinkera/config/env';
import { logServerError } from './logger';
import { getDatabase } from '@blinkera/database';

type BlinkeraAuth = ReturnType<typeof createBlinkeraAuth>;

const globalForAuth = globalThis as typeof globalThis & {
  blinkeraAuth?: BlinkeraAuth;
};

export function getGoogleClientId(): string | null {
  try {
    return parseGoogleClientId(process.env);
  } catch (error) {
    logServerError('auth.google_configuration_invalid', 'auth', error);
    return null;
  }
}

export function getAuth(): BlinkeraAuth {
  // Recreate if delivery mode changed (dev restarts / .env flips). Production
  // still caches a single instance after first successful configure.
  const configuredMode = process.env.EMAIL_DELIVERY?.trim();
  const cachedMode = (globalForAuth.blinkeraAuth as { __emailDelivery?: string } | undefined)?.__emailDelivery;
  if (globalForAuth.blinkeraAuth && configuredMode && cachedMode && cachedMode !== configuredMode) {
    globalForAuth.blinkeraAuth = undefined;
  }
  const googleClientId = getGoogleClientId();
  const cachedGoogle = (globalForAuth.blinkeraAuth as { __googleClientId?: string | null } | undefined)?.__googleClientId;
  if (globalForAuth.blinkeraAuth && (cachedGoogle ?? null) !== googleClientId) {
    globalForAuth.blinkeraAuth = undefined;
  }

  // Recreate development instances created before delivery tracking was added.
  const trackedAuth = globalForAuth.blinkeraAuth as { __verificationDeliveryTracking?: boolean } | undefined;
  if (globalForAuth.blinkeraAuth && !trackedAuth?.__verificationDeliveryTracking) {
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
      googleClientId,
      plugins: [nextCookies()]
    });
    (auth as { __emailDelivery?: string }).__emailDelivery = emailDelivery;
    (auth as { __verificationDeliveryTracking?: boolean }).__verificationDeliveryTracking = true;
    (auth as { __googleClientId?: string | null }).__googleClientId = googleClientId;
    globalForAuth.blinkeraAuth = auth;
  }

  return globalForAuth.blinkeraAuth;
}
