import { describe, expect, it } from 'vitest';
import { ApiConfigService } from '../config/api-config.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('returns an ok payload with readiness flags from config when DB/auth env are absent', async () => {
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
      await expect(controller.getHealth()).resolves.toEqual({
        status: 'ok',
        service: 'blinkera-api',
        organizationRoleModel: ['owner', 'admin', 'member', 'support', 'finance'],
        readiness: {
          database: 'missing',
          auth: 'disabled',
          marketplaceApi: {
            status: 'partial',
            migrated: [
              'projects',
              'project-detail',
              'opportunities',
              'opportunity-detail',
              'proposals',
              'recommendations',
              'ops-overview',
              'ops-requirements',
              'negotiations',
              'negotiation-detail',
              'agreements',
              'provider-negotiation-post',
              'customer-negotiation-post',
              'ops-opportunities',
              'ops-proposals',
              'ops-proposal-evaluate',
              'ops-proposal-shortlist',
              'ops-proposal-detail',
              'ops-opportunity-detail',
              'ops-proposal-negotiation',
              'ops-negotiation-open',
              'ops-negotiation-post',
              'ops-negotiation-close',
              'ops-agreement-draft',
              'ops-agreement-record',
              'proposal-withdraw',
              'provider-profile',
              'provider-profile-save',
              'provider-profile-transition'
            ],
            remaining: 'next_bff'
          }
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

  it('reports auth ready when Better Auth env is configured (without claiming marketplace ownership)', async () => {
    const previous = {
      DATABASE_URL: process.env.DATABASE_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
      EMAIL_DELIVERY: process.env.EMAIL_DELIVERY
    };
    delete process.env.DATABASE_URL;
    process.env.BETTER_AUTH_SECRET = 'test-secret-with-enough-length-123456';
    process.env.BETTER_AUTH_URL = 'http://127.0.0.1:3000';
    process.env.EMAIL_DELIVERY = 'outbox';

    try {
      const controller = new HealthController(new ApiConfigService());
      const health = await controller.getHealth();
      expect(health.readiness.auth).toBe('ready');
      expect(health.readiness.database).toBe('missing');
      expect(health.readiness.marketplaceApi).toEqual({
        status: 'partial',
        migrated: [
          'projects',
          'project-detail',
          'opportunities',
          'opportunity-detail',
          'proposals',
          'recommendations',
          'ops-overview',
          'ops-requirements',
          'negotiations',
          'negotiation-detail',
          'agreements',
          'provider-negotiation-post',
          'customer-negotiation-post',
          'ops-opportunities',
          'ops-proposals',
          'ops-proposal-evaluate',
          'ops-proposal-shortlist',
          'ops-proposal-detail',
          'ops-opportunity-detail',
          'ops-proposal-negotiation',
          'ops-negotiation-open',
          'ops-negotiation-post',
          'ops-negotiation-close',
          'ops-agreement-draft',
          'ops-agreement-record',
          'proposal-withdraw',
          'provider-profile',
          'provider-profile-save',
          'provider-profile-transition'
        ],
        remaining: 'next_bff'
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
