import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Request } from 'express';
import { createBlinkeraAuth } from '@blinkera/auth';
import { getDatabase } from '@blinkera/database';
import { parseGoogleClientId } from '@blinkera/config/env';
import { ApiConfigService } from '../config/api-config.service.js';

type BlinkeraAuth = ReturnType<typeof createBlinkeraAuth>;

function googleClientId(): string | null {
  try {
    return parseGoogleClientId(process.env);
  } catch {
    console.error(JSON.stringify({
      level: 'error',
      event: 'auth.google_configuration_invalid',
      message: 'GOOGLE_CLIENT_ID must be a valid Google OAuth client ID.'
    }));
    return null;
  }
}

@Injectable()
export class AuthService {
  private auth: BlinkeraAuth | null = null;

  constructor(@Inject(ApiConfigService) private readonly config: ApiConfigService) {}

  private getAuth(): BlinkeraAuth {
    if (this.config.authStatus !== 'configured' || this.config.databaseStatus !== 'configured') {
      throw new ServiceUnavailableException('Account access is not configured in this environment.');
    }
    if (!this.auth) {
      const authValues = this.config.authValues;
      const databaseUrl = this.config.databaseUrl;
      if (!authValues || !databaseUrl) {
        throw new ServiceUnavailableException('Account access is not configured in this environment.');
      }
      const mailtrapSandbox = authValues.MAILTRAP_USE_SANDBOX !== 'false';
      const sandboxInboxRaw = authValues.MAILTRAP_SANDBOX_INBOX_ID?.trim();
      const mailtrapSmtpPortRaw = authValues.MAILTRAP_SMTP_PORT?.trim();
      const smtpPortRaw = authValues.SMTP_PORT?.trim();
      this.auth = createBlinkeraAuth({
        db: getDatabase(databaseUrl),
        baseURL: authValues.BETTER_AUTH_URL,
        secret: authValues.BETTER_AUTH_SECRET,
        emailDelivery: authValues.EMAIL_DELIVERY,
        resendApiKey: authValues.RESEND_API_KEY,
        mailtrapApiKey: authValues.MAILTRAP_API_KEY,
        mailtrapSandbox,
        mailtrapSandboxInboxId: sandboxInboxRaw ? Number(sandboxInboxRaw) : null,
        mailtrapSmtpHost: authValues.MAILTRAP_SMTP_HOST,
        mailtrapSmtpPort: mailtrapSmtpPortRaw ? Number(mailtrapSmtpPortRaw) : null,
        mailtrapSmtpUser: authValues.MAILTRAP_SMTP_USER,
        mailtrapSmtpPass: authValues.MAILTRAP_SMTP_PASS,
        smtpHost: authValues.SMTP_HOST,
        smtpPort: smtpPortRaw ? Number(smtpPortRaw) : null,
        smtpUser: authValues.SMTP_USER,
        smtpPass: authValues.SMTP_PASS,
        emailFrom: authValues.EMAIL_FROM,
        googleClientId: googleClientId()
      });
    }
    return this.auth;
  }

  async getSession(request: Request) {
    const auth = this.getAuth();
    const headerBag = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (typeof value === 'string') {
        headerBag.set(key, value);
      } else if (Array.isArray(value)) {
        for (const entry of value) {
          headerBag.append(key, entry);
        }
      }
    }
    return auth.api.getSession({ headers: headerBag });
  }
}
