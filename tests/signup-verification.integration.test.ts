import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { asc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { createAuthMiddleware } from 'better-auth/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBlinkeraAuth } from '../shared/auth/src/create-auth';
import * as schema from '../database/src/schema';

const state = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  auth: null as unknown,
  db: null as unknown
}));

class TestRedirect extends Error {
  digest: string;
  constructor(public readonly path: string) {
    super(`Redirect: ${path}`);
    this.digest = `NEXT_REDIRECT;replace;${path};307;`;
  }
}

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({
    cookie: [...state.cookies].map(([key, value]) => `${key}=${value}`).join('; '),
    origin: 'http://localhost:3000'
  }),
  cookies: async () => ({
    get: (key: string) => state.cookies.has(key) ? { name: key, value: state.cookies.get(key)! } : undefined,
    set: (key: string, value: string) => { state.cookies.set(key, value); },
    delete: (key: string) => { state.cookies.delete(key); }
  })
}));
vi.mock('../frontend/src/lib/server/auth', () => ({ getAuth: () => state.auth }));
vi.mock('../frontend/src/lib/server/locale-redirect', () => ({
  redirectLocalized: async (path: string) => { throw new TestRedirect(path); },
  redirectWithMessage: async (path: string, key: string, message: string) => {
    throw new TestRedirect(`${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(message)}`);
  }
}));
vi.mock('../frontend/src/lib/server/provider-entry', () => ({ readProviderEntry: async () => null }));
vi.mock('../frontend/src/components/workspace', () => ({
  workspaceHomeForKind: (kind: string) => kind === 'provider' ? '/provider' : '/projects'
}));
vi.mock('@blinkera/database', async (importOriginal) => ({
  ...await importOriginal<typeof import('../database/src/index')>(),
  getDatabase: () => state.db
}));
vi.mock('../database/src/index', async (importOriginal) => ({
  ...await importOriginal<typeof import('../database/src/index')>(),
  getDatabase: () => state.db
}));

import {
  registerAction,
  resendEmailOtpAction,
  signInAction,
  signOutAction,
  verifyEmailOtpAction
} from '../frontend/src/lib/server/auth-actions';
import { readPendingVerification } from '../frontend/src/lib/server/pending-verification';

const password = 'correct-horse-battery';
const secret = 'test-auth-secret-must-be-32-characters';

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function redirected(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    if (error instanceof TestRedirect) return decodeURIComponent(error.path);
    throw error;
  }
  throw new Error('Expected a redirect.');
}

describe('signup, email verification, and automatic sign-in', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let auth: ReturnType<typeof createBlinkeraAuth>;

  function configure(emailDelivery: 'outbox' | 'resend' = 'outbox') {
    auth = createBlinkeraAuth({
      db,
      baseURL: 'http://localhost:3000',
      secret,
      emailDelivery,
      resendApiKey: 'test-key',
      plugins: [{
        id: 'test-cookies',
        hooks: {
          after: [{
            matcher: () => true,
            handler: createAuthMiddleware(async (ctx) => {
              const responseHeaders = ctx.context.responseHeaders;
              for (const cookie of responseHeaders?.getSetCookie?.() ?? []) {
                const pair = cookie.split(';')[0] ?? '';
                const index = pair.indexOf('=');
                if (index > 0) {
                  const key = pair.slice(0, index);
                  const value = pair.slice(index + 1);
                  if (value) state.cookies.set(key, value);
                  else state.cookies.delete(key);
                }
              }
            })
          }]
        }
      }]
    });
    state.auth = auth;
  }

  beforeEach(async () => {
    state.cookies.clear();
    vi.stubEnv('BETTER_AUTH_SECRET', secret);
    vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
    vi.stubEnv('EMAIL_DELIVERY', 'outbox');
    vi.stubEnv('DATABASE_URL', 'postgres://localhost/test');
    client = new PGlite();
    const directory = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(directory).filter((name) => /^\d+_.*\.sql$/.test(name)).sort()) {
      await client.exec(readFileSync(join(directory, file), 'utf8'));
    }
    db = drizzle(client, { schema });
    state.db = db;
    configure();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await client.close();
  });

  function register(email: string, intent = 'customer') {
    return redirected(registerAction(form({
      name: 'Test User',
      email,
      password,
      confirmPassword: password,
      intent
    })));
  }

  async function messages(email: string) {
    return db.select().from(schema.emailMessages)
      .where(eq(schema.emailMessages.recipient, email.toLowerCase()))
      .orderBy(asc(schema.emailMessages.createdAt));
  }

  async function latestCode(email: string) {
    const rows = await messages(email);
    const code = rows.at(-1)?.body?.match(/\b(\d{6})\b/)?.[1];
    if (!code) throw new Error('Expected verification code.');
    return code;
  }

  async function currentSession() {
    return auth.api.getSession({
      headers: new Headers({
        cookie: [...state.cookies].map(([key, value]) => `${key}=${value}`).join('; ')
      })
    });
  }

  it.each([
    ['customer', '/projects/new'],
    ['provider', '/provider-start']
  ])('registers a %s and signs them in only after the correct code', async (intent, destination) => {
    const email = `${intent}@example.com`;
    expect(await register(email.toUpperCase(), intent)).toBe('/register/check-email');
    expect(await readPendingVerification()).toMatchObject({ email, intent });
    expect(await currentSession()).toBeNull();

    const code = await latestCode(email);
    const wrong = code === '000000' ? '111111' : '000000';
    expect(await redirected(verifyEmailOtpAction(form({
      returnTo: '/register/check-email',
      verificationEmail: email,
      otp: wrong
    })))).toContain('/register/check-email?error=');
    expect(await currentSession()).toBeNull();
    expect((await db.select().from(schema.user))[0]?.emailVerified).toBe(false);

    const arabicCode = code.replace(/\d/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]!);
    const result = await redirected(verifyEmailOtpAction(form({
      returnTo: '/register/check-email',
      verificationEmail: email,
      otp: arabicCode
    })));
    expect(result.split('?')[0]).toBe(destination);
    const session = await currentSession();
    expect(session?.user.email).toBe(email);
    expect(session?.user.emailVerified).toBe(true);
    expect(await readPendingVerification()).toBeNull();

    const before = (await messages(email)).length;
    expect(await register(email, intent)).toContain('An account with that email already exists.');
    expect(await messages(email)).toHaveLength(before);
  });

  it('resumes unverified accounts through login and preserves the requested destination', async () => {
    const email = 'resume@example.com';
    await register(email);
    expect(await register(email)).toBe('/register/check-email');
    expect(await messages(email)).toHaveLength(2);

    expect(await redirected(resendEmailOtpAction(form({
      returnTo: '/register/check-email',
      verificationEmail: email
    })))).toBe('/register/check-email');
    expect(await messages(email)).toHaveLength(3);

    expect(await redirected(verifyEmailOtpAction(form({
      returnTo: '/register/check-email',
      verificationEmail: 'other@example.com',
      otp: await latestCode(email)
    })))).toContain('A different email');

    expect(await redirected(signInAction(form({
      email,
      password,
      next: '/account/preferences'
    })))).toBe('/account/verify-email');

    const result = await redirected(verifyEmailOtpAction(form({
      returnTo: '/account/verify-email',
      verificationEmail: email,
      otp: await latestCode(email)
    })));
    expect(result.split('?')[0]).toBe('/account/preferences');
    expect((await currentSession())?.user.email).toBe(email);

    await redirected(signOutAction());
    expect(await currentSession()).toBeNull();
    expect(await redirected(verifyEmailOtpAction(form({
      returnTo: '/register/check-email',
      email,
      otp: '123456'
    })))).toContain('Your verification session has expired.');
  });

  it('records delivery success and failure without losing the pending account', async () => {
    configure('resend');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'sent-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response('failed', { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'sent-2' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const email = 'delivery@example.test';
    expect(await register(email)).toBe('/register/check-email');
    expect((await readPendingVerification())?.delivery).toBe('sent');

    expect(await redirected(resendEmailOtpAction(form({
      returnTo: '/register/check-email',
      verificationEmail: email
    })))).toContain('error=');
    expect((await readPendingVerification())?.delivery).toBe('failed');

    expect(await redirected(resendEmailOtpAction(form({
      returnTo: '/register/check-email',
      verificationEmail: email
    })))).toContain('A new verification code was sent.');
    expect((await readPendingVerification())?.delivery).toBe('sent');

    const cookie = state.cookies.get('blinkera_pending_verification')!;
    state.cookies.set('blinkera_pending_verification', `x${cookie}`);
    expect(await readPendingVerification()).toBeNull();
  });
});
