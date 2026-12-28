import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBlinkeraAuth } from '../shared/auth/src/create-auth';
import { trustedAuthClientIp } from '../shared/auth/src/auth-rate-limit';
import { deliverAuthEmail } from '../shared/auth/src/email-delivery';
import * as schema from '../database/src/schema';

describe('authentication limits and email privacy', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  const auth = () => createBlinkeraAuth({
    db,
    baseURL: 'http://localhost:3000',
    secret: 'test-auth-secret-must-be-32-characters',
    emailDelivery: 'outbox'
  });

  beforeAll(async () => {
    client = new PGlite();
    const directory = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(directory).filter((name) => /^\d+_.*\.sql$/.test(name)).sort()) {
      await client.exec(readFileSync(join(directory, file), 'utf8'));
    }
    db = drizzle(client, { schema });
  });

  beforeEach(async () => {
    vi.stubEnv('AUTH_TRUSTED_IP_HEADER', '');
    vi.stubEnv('VERCEL', '');
    await db.delete(schema.verification);
    await db.delete(schema.emailMessages);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    await client.close();
  });

  it('shares normalized account limits between server actions and HTTP requests', async () => {
    const instance = auth();
    for (let i = 0; i < 8; i += 1) {
      await instance.api.requestPasswordResetEmailOTP({
        body: { email: i % 2 === 0 ? 'Person@Example.Test' : 'person@example.test' },
        headers: new Headers({ 'x-forwarded-for': `192.0.2.${i + 1}` })
      });
    }
    await expect(auth().api.requestPasswordResetEmailOTP({
      body: { email: 'person@example.test' }
    })).rejects.toMatchObject({ statusCode: 429 });

    const response = await instance.handler(new Request('http://localhost:3000/api/auth/email-otp/request-password-reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({ email: 'person@example.test' })
    }));
    expect(response.status).toBe(429);

    await expect(instance.api.requestPasswordResetEmailOTP({
      body: { email: 'another@example.test' }
    })).resolves.toBeDefined();

    const counters = await db.select().from(schema.verification)
      .where(like(schema.verification.identifier, 'blinkera-auth-rate:%'));
    expect(counters.length).toBeGreaterThan(0);
    expect(JSON.stringify(counters)).not.toContain('person@example.test');

    await db.update(schema.verification).set({ expiresAt: new Date(Date.now() - 1000) })
      .where(like(schema.verification.identifier, 'blinkera-auth-rate:%'));
    await expect(instance.api.requestPasswordResetEmailOTP({
      body: { email: 'person@example.test' }
    })).resolves.toBeDefined();
  });

  it('limits sign-in attempts for one account', async () => {
    const instance = auth();
    for (let i = 0; i < 15; i += 1) {
      await expect(instance.api.signInEmail({
        body: { email: 'missing@example.test', password: 'incorrect-password' }
      })).rejects.not.toMatchObject({ statusCode: 429 });
    }
    await expect(instance.api.signInEmail({
      body: { email: 'MISSING@example.test', password: 'incorrect-password' }
    })).rejects.toMatchObject({ statusCode: 429 });
  });

  it('uses client IP headers only when explicitly trusted', async () => {
    const headers = new Headers({
      'x-forwarded-for': '192.0.2.1',
      'x-real-ip': '192.0.2.2',
      'x-vercel-forwarded-for': '192.0.2.3'
    });
    expect(trustedAuthClientIp(headers, {})).toBeNull();
    expect(trustedAuthClientIp(headers, { AUTH_TRUSTED_IP_HEADER: 'x-real-ip' })).toBe('192.0.2.2');
    expect(trustedAuthClientIp(headers, { VERCEL: '1' })).toBe('192.0.2.3');
    expect(trustedAuthClientIp(
      new Headers({ 'x-real-ip': '192.0.2.1, 192.0.2.2' }),
      { AUTH_TRUSTED_IP_HEADER: 'x-real-ip' }
    )).toBeNull();

    vi.stubEnv('AUTH_TRUSTED_IP_HEADER', 'x-real-ip');
    const instance = auth();
    for (let i = 0; i < 5; i += 1) {
      await instance.api.requestPasswordResetEmailOTP({
        body: { email: `ip-${i}@example.test` },
        headers
      });
    }
    const counters = await db.select().from(schema.verification)
      .where(like(schema.verification.identifier, 'blinkera-auth-rate:%'));
    expect(counters.some((row) => row.value === '5')).toBe(true);
  });

  it('redacts production email records and preserves the development outbox', async () => {
    const sent = vi.fn(async () => new Response(JSON.stringify({ id: 'provider-message-1' }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    }));
    vi.stubGlobal('fetch', sent);
    const message = {
      recipient: 'person@example.test',
      purpose: 'reset_password' as const,
      link: 'https://blinkera.test/reset?token=private-token',
      body: 'Your code is 654321',
      subject: 'Reset password'
    };

    vi.stubEnv('NODE_ENV', 'production');
    await expect(deliverAuthEmail(db, { mode: 'resend', resendApiKey: 'test-key' }, message))
      .resolves.toEqual({ status: 'resend' });
    expect(sent).toHaveBeenCalledTimes(1);
    const request = sent.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(request[1].body)).toContain('654321');
    expect(String(request[1].body)).toContain('Your code is 654321');

    await deliverAuthEmail(db, { mode: 'outbox' }, { ...message, recipient: 'reserved@example.com' });
    const production = await db.select().from(schema.emailMessages);
    expect(production).toHaveLength(2);
    for (const row of production) {
      expect(row.link).toBe('');
      expect(row.body).toContain('[content redacted]');
      expect(JSON.stringify(row)).not.toContain('654321');
      expect(JSON.stringify(row)).not.toContain('private-token');
    }
    expect(production.find((row) => row.recipient === message.recipient)?.body)
      .toContain('resend:provider-message-1');

    await db.delete(schema.emailMessages);
    vi.stubEnv('NODE_ENV', 'development');
    await deliverAuthEmail(db, { mode: 'outbox' }, message);
    const [development] = await db.select().from(schema.emailMessages);
    expect(development).toMatchObject({ link: message.link, body: message.body });
  });
});
