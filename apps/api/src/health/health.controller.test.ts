import { describe, expect, it } from 'vitest';
import { ApiConfigService } from '../config/api-config.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('returns an ok payload with readiness flags from config', () => {
    const previous = {
      API_PORT: process.env.API_PORT,
      DATABASE_URL: process.env.DATABASE_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
      EMAIL_DELIVERY: process.env.EMAIL_DELIVERY
    };
    delete process.env.DATABASE_URL;
    delete process.env.BETTER_AUTH_SECRET;
    delete process.env.BETTER_AUTH_URL;
    delete process.env.EMAIL_DELIVERY;

    try {
      const controller = new HealthController(new ApiConfigService());
      expect(controller.getHealth()).toEqual({
        status: 'ok',
        service: 'blinkera-api',
        organizationRoleModel: ['owner', 'admin', 'member'],
        readiness: {
          database: 'missing',
          auth: 'disabled'
        }
      });
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  });
});
