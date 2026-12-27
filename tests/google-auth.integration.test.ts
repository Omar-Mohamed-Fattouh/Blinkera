import { generateKeyPairSync, randomUUID, sign, type KeyObject } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBlinkeraAuth } from '../shared/auth/src/create-auth';
import * as schema from '../database/src/schema';
import { parseGoogleClientId } from '../shared/config/src/env';

const requireFromAuth = createRequire(join(process.cwd(), 'shared', 'auth', 'package.json'));
const { OAuth2Client } = requireFromAuth('google-auth-library') as typeof import('../shared/auth/node_modules/google-auth-library');

const baseURL = 'http://localhost:3000';
const clientId = 'test-client.apps.googleusercontent.com';
const password = 'correct-horse-battery';
const migrationDirectory = join(process.cwd(), 'database', 'drizzle');

function cookiePairs(response: Response): string {
  return response.headers.getSetCookie().map((value) => value.split(';')[0]).filter(Boolean).join('; ');
}

describe('Google authentication', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let auth: ReturnType<typeof createBlinkeraAuth>;
  let testIndex = 0;
  let privateKey: KeyObject;
  let publicPem: string;
  let otherPrivateKey: KeyObject;

  beforeAll(() => {
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    privateKey = keys.privateKey;
    publicPem = keys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    otherPrivateKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  });

  beforeEach(async () => {
    testIndex += 1;
    vi.spyOn(OAuth2Client.prototype, 'getFederatedSignonCertsAsync').mockResolvedValue({
      certs: { 'test-key': publicPem },
      format: 'PEM'
    } as never);
    client = new PGlite();
    for (const file of readdirSync(migrationDirectory).filter((name) => /^\d+_.*\.sql$/.test(name)).sort()) {
      await client.exec(readFileSync(join(migrationDirectory, file), 'utf8'));
    }
    db = drizzle(client, { schema });
    auth = createBlinkeraAuth({
      db,
      baseURL,
      secret: 'test-auth-secret-must-be-32-characters',
      emailDelivery: 'outbox',
      googleClientId: clientId
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await client.close();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  async function challenge() {
    const response = await auth.handler(new Request(`${baseURL}/api/auth/google/challenge`, {
      headers: { 'x-forwarded-for': `192.0.2.${testIndex}` }
    }));
    const body = await response.json() as { clientId: string; nonce: string };
    expect(response.status, JSON.stringify(body)).toBe(200);
    return { nonce: body.nonce, cookie: cookiePairs(response), response };
  }

  function token(nonce: string, claims: Record<string, unknown> = {}, key: KeyObject = privateKey) {
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const header = encode({ alg: 'RS256', kid: 'test-key', typ: 'JWT' });
    const payload = encode({
      iss: 'https://accounts.google.com',
      aud: clientId,
      sub: 'google-user-1',
      email: 'amina@gmail.com',
      email_verified: true,
      name: 'Amina Hassan',
      picture: 'https://example.test/avatar.png',
      iat: now - 10,
      exp: now + 3600,
      nonce,
      ...claims
    });
    const signature = sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), key).toString('base64url');
    return `${header}.${payload}.${signature}`;
  }

  async function post(body: unknown, cookie: string, origin = baseURL) {
    return auth.handler(new Request(`${baseURL}/api/auth/sign-in/google`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie, 'x-forwarded-for': `192.0.2.${testIndex}` },
      body: JSON.stringify(body)
    }));
  }

  async function google(
    claims: Record<string, unknown> = {},
    options: { mode?: 'signin' | 'link'; sessionCookie?: string; key?: KeyObject; rawToken?: string } = {}
  ) {
    const current = await challenge();
    const cookie = [current.cookie, options.sessionCookie].filter(Boolean).join('; ');
    const idToken = options.rawToken ?? token(current.nonce, claims, options.key);
    const response = await post({ idToken, ...(options.mode ? { mode: options.mode } : {}) }, cookie);
    const body = await response.json() as Record<string, unknown>;
    const sessionCookie = response.headers.getSetCookie()
      .filter((value) => value.includes('session_token='))
      .map((value) => value.split(';')[0])
      .join('; ');
    return { response, body, sessionCookie };
  }

  async function passwordUser(email = 'amina@gmail.com', verified = true) {
    await auth.api.signUpEmail({ body: { name: 'Original Name', email, password } });
    if (verified) {
      await db.update(schema.user).set({ emailVerified: true }).where(eq(schema.user.email, email));
    }
    const [created] = await db.select().from(schema.user).where(eq(schema.user.email, email));
    return created!;
  }

  async function currentSession(cookie: string) {
    return auth.api.getSession({ headers: new Headers({ cookie }) });
  }

  it('creates a verified user and issues the existing application session', async () => {
    const result = await google();
    expect(result.response.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toEqual({ success: true, outcome: 'created' });

    const users = await db.select().from(schema.user);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      name: 'Amina Hassan',
      email: 'amina@gmail.com',
      emailVerified: true,
      image: 'https://example.test/avatar.png'
    });
    const accounts = await db.select().from(schema.account);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({
      providerId: 'google',
      accountId: 'google-user-1',
      userId: users[0]!.id,
      idToken: null,
      accessToken: null,
      refreshToken: null,
      password: null
    });
    expect(await db.select().from(schema.member)).toHaveLength(0);
    const session = await currentSession(result.sessionCookie);
    expect(session?.user.id).toBe(users[0]!.id);
    const issued = result.response.headers.getSetCookie().find((value) => value.includes('session_token='));
    expect(issued?.toLowerCase()).toContain('httponly');
  });

  it('signs in a returning Google user by Google ID without creating another account', async () => {
    const first = await google();
    const firstSession = await currentSession(first.sessionCookie);
    const second = await google({ email: 'changed@gmail.com', name: 'Changed Name' });
    expect(second.response.status, JSON.stringify(second.body)).toBe(200);
    expect(second.body.outcome).toBe('existing');
    const secondSession = await currentSession(second.sessionCookie);
    expect(secondSession?.user.id).toBe(firstSession?.user.id);
    expect(await db.select().from(schema.user)).toHaveLength(1);
    expect(await db.select().from(schema.account)).toHaveLength(1);
  });

  it('links a verified email account and preserves its password, roles, and organization', async () => {
    const existing = await passwordUser();
    const organizationId = randomUUID();
    await db.insert(schema.organization).values({
      id: organizationId,
      name: 'Platform',
      slug: 'platform',
      kind: 'platform',
      createdAt: new Date()
    });
    await db.insert(schema.member).values({
      id: randomUUID(),
      organizationId,
      userId: existing.id,
      role: 'finance'
    });

    const result = await google({ email: 'AMINA@gmail.com', role: 'owner' });
    expect(result.response.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body.outcome).toBe('linked');
    const session = await currentSession(result.sessionCookie);
    expect(session?.user.id).toBe(existing.id);
    expect(session?.user.name).toBe('Original Name');
    expect(session?.session.activeOrganizationId).toBe(organizationId);
    expect(await db.select().from(schema.user)).toHaveLength(1);
    const members = await db.select().from(schema.member);
    expect(members).toHaveLength(1);
    expect(members[0]!.role).toBe('finance');
    expect((await db.select().from(schema.account)).map((item) => item.providerId).sort())
      .toEqual(['credential', 'google']);

    const login = await auth.api.signInEmail({
      body: { email: 'amina@gmail.com', password },
      returnHeaders: true
    });
    expect(login.response.user.id).toBe(existing.id);
    await expect(auth.api.signInEmail({
      body: { email: 'amina@gmail.com', password: 'incorrect-password' }
    })).rejects.toThrow();
  });

  it('rejects invalid, forged, expired, and incorrectly scoped tokens', async () => {
    const now = Math.floor(Date.now() / 1000);
    const attempts = [
      await google({}, { rawToken: 'not-a-token' }),
      await google({}, { key: otherPrivateKey }),
      await google({ aud: 'another-client.apps.googleusercontent.com' }),
      await google({ iss: 'https://attacker.example' }),
      await google({ azp: 'another-client.apps.googleusercontent.com' }),
      await google({ iat: now - 7200, exp: now - 3600 }),
      await google({ iat: now - 120, exp: now - 30 }),
      await google({ nonce: 'different-browser' })
    ];
    for (const attempt of attempts) {
      expect(attempt.response.status, JSON.stringify(attempt.body)).toBe(401);
    }
    expect(attempts[5]!.body.code).toBe('GOOGLE_TOKEN_EXPIRED');
    expect(attempts[6]!.body.code).toBe('GOOGLE_TOKEN_EXPIRED');
    expect(await db.select().from(schema.user)).toHaveLength(0);
    expect(await db.select().from(schema.session)).toHaveLength(0);
  });

  it('never creates or links accounts using an unverified email', async () => {
    const existing = await passwordUser();
    const unverified = await google({ email_verified: false });
    expect(unverified.response.status).toBe(403);
    expect(unverified.body.code).toBe('GOOGLE_EMAIL_UNVERIFIED');

    await db.update(schema.user).set({ emailVerified: false }).where(eq(schema.user.id, existing.id));
    const localUnverified = await google();
    expect(localUnverified.response.status).toBe(403);
    expect(localUnverified.body.code).toBe('GOOGLE_LOCAL_EMAIL_UNVERIFIED');
    expect((await db.select().from(schema.account)).map((item) => item.providerId)).toEqual(['credential']);
    expect(await db.select().from(schema.session)).toHaveLength(0);
  });

  it('requires an authenticated explicit link for email addresses not hosted by Google', async () => {
    const existing = await passwordUser('buyer@example.test');
    const claims = { email: 'buyer@example.test', sub: 'google-buyer' };
    const blocked = await google(claims);
    expect(blocked.response.status).toBe(409);
    expect(blocked.body.code).toBe('GOOGLE_LINK_REQUIRED');

    const login = await auth.api.signInEmail({
      body: { email: existing.email, password },
      returnHeaders: true
    });
    const sessionCookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');

    const mismatch = await google({ email: 'other@gmail.com' }, { mode: 'link', sessionCookie });
    expect(mismatch.response.status).toBe(409);

    const linked = await google(claims, { mode: 'link', sessionCookie });
    expect(linked.response.status, JSON.stringify(linked.body)).toBe(200);
    expect(linked.body.outcome).toBe('linked');
    expect((await currentSession(sessionCookie))?.user.id).toBe(existing.id);

    const returning = await google(claims);
    expect(returning.response.status, JSON.stringify(returning.body)).toBe(200);
    expect(returning.body.outcome).toBe('existing');
    expect(await db.select().from(schema.user)).toHaveLength(1);
  });

  it('links Google Workspace accounts automatically', async () => {
    await passwordUser('staff@example.test');
    const result = await google({ email: 'staff@example.test', hd: 'example.test' });
    expect(result.response.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body.outcome).toBe('linked');
  });

  it('prevents duplicate accounts and rejects a different Google identity for the same email', async () => {
    const first = await google();
    expect(first.response.status).toBe(200);
    const conflict = await google({ sub: 'google-user-2' });
    expect(conflict.response.status).toBe(409);
    expect(conflict.body.code).toBe('GOOGLE_ACCOUNT_CONFLICT');

    const [a, b] = await Promise.all([
      google({ sub: 'concurrent-user', email: 'concurrent@gmail.com' }),
      google({ sub: 'concurrent-user', email: 'concurrent@gmail.com' })
    ]);
    expect([a.response.status, b.response.status]).toContain(200);
    const users = await db.select().from(schema.user);
    expect(users.map((item) => item.email).sort()).toEqual(['amina@gmail.com', 'concurrent@gmail.com']);
    expect(await db.select().from(schema.account)).toHaveLength(2);
  });

  it('rejects replayed tokens, cross-origin requests, and frontend-supplied user data', async () => {
    const current = await challenge();
    const idToken = token(current.nonce);

    const crossOrigin = await post({ idToken }, current.cookie, 'https://attacker.example');
    expect(crossOrigin.status).toBe(403);

    const noCookie = await post({ idToken }, '');
    expect(noCookie.status).toBe(401);

    const injected = await post({ idToken, email: 'admin@gmail.com', role: 'owner' }, current.cookie);
    expect(injected.status).toBe(400);

    const success = await post({ idToken }, current.cookie);
    expect(success.status, await success.clone().text()).toBe(200);

    const replay = await post({ idToken }, current.cookie);
    expect(replay.status).toBe(401);
    expect(await db.select().from(schema.session)).toHaveLength(1);
  });

  it('lets a Google-only user add a password through the existing recovery flow', async () => {
    const result = await google();
    expect(result.response.status).toBe(200);
    await auth.api.requestPasswordResetEmailOTP({ body: { email: 'amina@gmail.com' } });
    const messages = await db.select().from(schema.emailMessages)
      .where(eq(schema.emailMessages.recipient, 'amina@gmail.com'));
    const otp = messages.map((message) => message.body?.match(/\b(\d{6})\b/)?.[1]).find(Boolean);
    expect(otp).toBeTruthy();
    await auth.api.resetPasswordEmailOTP({ body: { email: 'amina@gmail.com', otp: otp!, password } });
    const login = await auth.api.signInEmail({ body: { email: 'amina@gmail.com', password } });
    expect(login.user.email).toBe('amina@gmail.com');
  });

  it('keeps Google sign-in disabled when no client ID is configured', async () => {
    const disabled = createBlinkeraAuth({
      db,
      baseURL,
      secret: 'test-auth-secret-must-be-32-characters',
      emailDelivery: 'outbox'
    });
    const response = await disabled.handler(new Request(`${baseURL}/api/auth/google/challenge`));
    expect(response.status).toBe(404);
    expect(parseGoogleClientId({})).toBeNull();
    expect(parseGoogleClientId({ GOOGLE_CLIENT_ID: ` ${clientId} ` })).toBe(clientId);
    expect(() => parseGoogleClientId({ GOOGLE_CLIENT_ID: 'invalid' })).toThrow();
  });
});
