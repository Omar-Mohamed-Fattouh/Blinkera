import { describe, expect, it } from 'vitest';
import {
  devEmailOutboxEnabled,
  getRedisConnectionOptions,
  localAuthSecretExample,
  parseApiEnvironment,
  parseAuthEnvironment,
  parseDatabaseEnvironment,
  parseWorkerEnvironment,
  readApiRuntimeEnvironment,
  readAuthEnvironment,
  readMarketplaceApiBaseUrl,
  sandboxPaymentConfirmEnabled
} from '../packages/config/src/env';

describe('server environment validation', () => {
  it('accepts a PostgreSQL connection URL', () => {
    expect(parseDatabaseEnvironment({
      DATABASE_URL: 'postgresql://blinkera:local-only@127.0.0.1:5432/blinkera'
    })).toEqual({
      DATABASE_URL: 'postgresql://blinkera:local-only@127.0.0.1:5432/blinkera'
    });
  });

  it('rejects missing and non-PostgreSQL database URLs without echoing credentials', () => {
    expect(() => parseDatabaseEnvironment({})).toThrow('DATABASE_URL must be a valid PostgreSQL connection URL.');
    expect(() => parseDatabaseEnvironment({
      DATABASE_URL: 'mysql://user:private-password@example.test/database'
    })).toThrow('DATABASE_URL must be a valid PostgreSQL connection URL.');
  });

  it('requires valid PostgreSQL and Redis URLs before a worker can start', () => {
    expect(parseWorkerEnvironment({
      DATABASE_URL: 'postgresql://blinkera:password@127.0.0.1:5432/blinkera',
      REDIS_URL: 'redis://127.0.0.1:6379/2'
    })).toEqual({
      DATABASE_URL: 'postgresql://blinkera:password@127.0.0.1:5432/blinkera',
      REDIS_URL: 'redis://127.0.0.1:6379/2'
    });
    expect(() => parseWorkerEnvironment({
      DATABASE_URL: 'postgresql://blinkera:password@127.0.0.1:5432/blinkera',
      REDIS_URL: 'https://example.test'
    })).toThrow('DATABASE_URL and REDIS_URL must be valid PostgreSQL and Redis connection URLs.');
  });

  it('converts Redis URLs to connection options and rejects invalid database indexes', () => {
    expect(getRedisConnectionOptions('rediss://user:pass@cache.example.test/2')).toEqual({
      host: 'cache.example.test',
      port: 6379,
      username: 'user',
      password: 'pass',
      db: 2,
      tls: {}
    });
    expect(() => getRedisConnectionOptions('redis://localhost/not-a-database')).toThrow(
      'REDIS_URL must contain a non-negative integer database index.'
    );
  });

  it('keeps authentication disabled until its variables are present and rejects unsafe production settings', () => {
    expect(readAuthEnvironment({})).toEqual({ status: 'disabled' });
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'outbox'
    }).status).toBe('configured');
    expect(devEmailOutboxEnabled({
      NODE_ENV: 'development',
      BLINKERA_DEV_EMAIL_OUTBOX: 'true'
    })).toBe(true);
    expect(devEmailOutboxEnabled({
      NODE_ENV: 'production',
      BLINKERA_DEV_EMAIL_OUTBOX: 'true'
    })).toBe(false);

    expect(sandboxPaymentConfirmEnabled({
      NODE_ENV: 'development',
      BLINKERA_SANDBOX_AUTO_CONFIRM: 'true'
    })).toBe(true);
    expect(sandboxPaymentConfirmEnabled({
      NODE_ENV: 'development',
      BLINKERA_SANDBOX_AUTO_CONFIRM: 'false'
    })).toBe(false);
    expect(sandboxPaymentConfirmEnabled({
      NODE_ENV: 'development'
    })).toBe(false);
    expect(sandboxPaymentConfirmEnabled({
      NODE_ENV: 'production',
      BLINKERA_SANDBOX_AUTO_CONFIRM: 'true'
    })).toBe(false);

    expect(readAuthEnvironment({
      NODE_ENV: 'production',
      BETTER_AUTH_SECRET: localAuthSecretExample,
      BETTER_AUTH_URL: 'https://blinkera.example',
      EMAIL_DELIVERY: 'unconfigured'
    })).toEqual({ status: 'invalid' });
    expect(readAuthEnvironment({
      NODE_ENV: 'production',
      BETTER_AUTH_SECRET: 'production-secret-must-be-replaced-later',
      BETTER_AUTH_URL: 'https://blinkera.example',
      EMAIL_DELIVERY: 'outbox'
    })).toEqual({ status: 'invalid' });
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'resend'
    })).toEqual({ status: 'invalid' });
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'resend',
      RESEND_API_KEY: 're_test_key'
    }).status).toBe('configured');
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'outbox',
      RESEND_API_KEY: 're_test_key'
    })).toMatchObject({
      status: 'configured',
      values: { EMAIL_DELIVERY: 'resend' }
    });
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'mailtrap'
    })).toEqual({ status: 'invalid' });
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'mailtrap',
      MAILTRAP_API_KEY: 'mt_test_key',
      MAILTRAP_USE_SANDBOX: 'true',
      MAILTRAP_SANDBOX_INBOX_ID: '123456'
    }).status).toBe('configured');
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'mailtrap',
      MAILTRAP_SMTP_HOST: 'sandbox.smtp.mailtrap.io',
      MAILTRAP_SMTP_PORT: '2525',
      MAILTRAP_SMTP_USER: 'smtp_user',
      MAILTRAP_SMTP_PASS: 'smtp_pass'
    }).status).toBe('configured');
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'smtp'
    })).toEqual({ status: 'invalid' });
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'smtp',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_USER: 'you@gmail.com',
      SMTP_PASS: 'app-password-here'
    }).status).toBe('configured');
    expect(readAuthEnvironment({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'mailtrap',
      MAILTRAP_API_KEY: 'mt_test_key',
      RESEND_API_KEY: 're_test_key',
      MAILTRAP_SANDBOX_INBOX_ID: '123456'
    })).toMatchObject({
      status: 'configured',
      values: { EMAIL_DELIVERY: 'mailtrap' }
    });
    expect(() => parseAuthEnvironment({})).toThrow('Authentication environment variables are missing or invalid.');
  });

  it('parses the Nest API port and reports database/auth readiness separately', () => {
    expect(parseApiEnvironment({})).toEqual({ API_PORT: 3001 });
    expect(parseApiEnvironment({ API_PORT: '3010' })).toEqual({ API_PORT: 3010 });
    expect(() => parseApiEnvironment({ API_PORT: '0' })).toThrow('API_PORT must be a positive integer.');
    expect(readApiRuntimeEnvironment({}).database.status).toBe('missing');
    expect(readApiRuntimeEnvironment({}).auth.status).toBe('disabled');
    expect(readApiRuntimeEnvironment({
      DATABASE_URL: 'postgresql://blinkera:local-only@127.0.0.1:5432/blinkera',
      BETTER_AUTH_SECRET: 'local-development-auth-secret-value',
      BETTER_AUTH_URL: 'http://localhost:3000',
      EMAIL_DELIVERY: 'outbox'
    })).toMatchObject({
      database: { status: 'configured' },
      auth: { status: 'configured' }
    });
  });

  it('resolves marketplace API base URL with opt-out and explicit override', () => {
    expect(readMarketplaceApiBaseUrl({})).toBe('http://127.0.0.1:3001');
    expect(readMarketplaceApiBaseUrl({ API_PORT: '3010' })).toBe('http://127.0.0.1:3010');
    expect(readMarketplaceApiBaseUrl({ BLINKERA_API_BASE_URL: '' })).toBeNull();
    expect(readMarketplaceApiBaseUrl({
      BLINKERA_API_BASE_URL: 'https://api.blinkera.example/v1'
    })).toBe('https://api.blinkera.example');
    expect(readMarketplaceApiBaseUrl({ BLINKERA_API_BASE_URL: 'not-a-url' })).toBeNull();
  });
});


