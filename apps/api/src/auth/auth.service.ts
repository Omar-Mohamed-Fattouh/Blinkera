import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Request } from 'express';
import { createBlinkeraAuth } from '@blinkera/auth';
import { getDatabase } from '@blinkera/database';
import { ApiConfigService } from '../config/api-config.service.js';

type BlinkeraAuth = ReturnType<typeof createBlinkeraAuth>;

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
      this.auth = createBlinkeraAuth({
        db: getDatabase(databaseUrl),
        baseURL: authValues.BETTER_AUTH_URL,
        secret: authValues.BETTER_AUTH_SECRET,
        emailDelivery: authValues.EMAIL_DELIVERY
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
