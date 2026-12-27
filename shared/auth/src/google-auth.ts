import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint, getAuthoritativeSessionFromCtx } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { and, eq, gt, like, lt, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { account, member, organization, session, user, verification } from '@blinkera/database/schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

const nonceLifetimeSeconds = 10 * 60;
const noncePrefix = 'google-signin-nonce:';

type ErrorStatus = 'BAD_REQUEST' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'CONFLICT' | 'SERVICE_UNAVAILABLE';

function fail(status: ErrorStatus, code: string, message: string): never {
  throw new APIError(status, { code, message });
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function equal(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

function readCookie(headers: Headers, name: string): string | null {
  for (const part of (headers.get('cookie') ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

function isUniqueViolation(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth += 1) {
    if ('code' in current && current.code === '23505') return true;
    current = 'cause' in current ? current.cause : undefined;
  }
  return false;
}

type GoogleIdentity = {
  googleId: string;
  email: string;
  name: string;
  image: string | null;
  nonce: string;
  authoritative: boolean;
};

export function googleAuthPlugin<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(options: {
  db: Database<TQueryResult, TFullSchema, TSchema>;
  clientId: string;
  baseURL: string;
}) {
  const { db, clientId } = options;
  const base = new URL(options.baseURL);
  const secure = base.protocol === 'https:';
  const cookieName = secure ? '__Host-blinkera_google_nonce' : 'blinkera_google_nonce';
  const cookieAttributes = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
  const client = new OAuth2Client({ clientId });

  async function verify(idToken: string): Promise<GoogleIdentity> {
    const invalid = (): never => fail('UNAUTHORIZED', 'GOOGLE_INVALID_TOKEN', 'Google sign-in could not be verified. Please try again.');
    const parts = idToken.split('.');
    if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return invalid();
    try {
      const header: unknown = JSON.parse(Buffer.from(parts[0]!, 'base64url').toString('utf8'));
      if (!header || typeof header !== 'object' || !('alg' in header) || header.alg !== 'RS256') return invalid();
    } catch (error) {
      if (error instanceof APIError) throw error;
      return invalid();
    }

    let payload: TokenPayload | undefined;
    try {
      const ticket = await client.verifyIdToken({ idToken, audience: clientId });
      payload = ticket.getPayload();
    } catch (error) {
      // Google's verification errors can contain the token itself; never forward or log them.
      if (error instanceof Error && error.message.startsWith('Token used too late')) {
        return fail('UNAUTHORIZED', 'GOOGLE_TOKEN_EXPIRED', 'Your Google sign-in request has expired. Please try again.');
      }
      if (error instanceof Error && error.message.startsWith('Failed to retrieve verification certificates')) {
        return fail('SERVICE_UNAVAILABLE', 'GOOGLE_UNAVAILABLE', 'Google sign-in is temporarily unavailable. Please try again later.');
      }
      return invalid();
    }
    if (!payload) return invalid();

    const now = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== clientId
      || (payload.iss !== 'accounts.google.com' && payload.iss !== 'https://accounts.google.com')
      || (payload.azp !== undefined && payload.azp !== clientId)
      || typeof payload.sub !== 'string'
      || !payload.sub
      || payload.sub.length > 255
      || typeof payload.exp !== 'number'
      || typeof payload.iat !== 'number'
      || typeof payload.email !== 'string'
    ) {
      return invalid();
    }
    if (payload.exp <= now) {
      return fail('UNAUTHORIZED', 'GOOGLE_TOKEN_EXPIRED', 'Your Google sign-in request has expired. Please try again.');
    }
    if (payload.email_verified !== true) {
      return fail('FORBIDDEN', 'GOOGLE_EMAIL_UNVERIFIED', 'Verify your Google email address before signing in.');
    }
    const email = payload.email.trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return invalid();

    let image: string | null = null;
    if (typeof payload.picture === 'string') {
      try {
        const picture = new URL(payload.picture);
        if (picture.protocol === 'https:') image = picture.toString();
      } catch {
        image = null;
      }
    }
    const name = (typeof payload.name === 'string' ? payload.name.trim() : '') || email.split('@')[0] || email;
    return {
      googleId: payload.sub,
      email,
      name: name.slice(0, 80),
      image,
      nonce: typeof payload.nonce === 'string' ? payload.nonce : '',
      authoritative: email.endsWith('@gmail.com') || (typeof payload.hd === 'string' && payload.hd.length > 0)
    };
  }

  const challenge = createAuthEndpoint('/google/challenge', {
    method: 'GET'
  }, async (ctx) => {
    const headers = ctx.headers ?? ctx.request?.headers ?? new Headers();
    const fetchSite = headers.get('sec-fetch-site');
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      return fail('FORBIDDEN', 'GOOGLE_INVALID_ORIGIN', 'This sign-in request is not allowed.');
    }
    const now = new Date();
    await db.delete(verification).where(and(
      like(verification.identifier, `${noncePrefix}%`),
      lt(verification.expiresAt, now)
    ));

    // Reuse a still-valid challenge so multiple open sign-in tabs do not invalidate each other.
    const existing = readCookie(headers, cookieName);
    if (existing && /^[a-f0-9]{64}$/.test(existing)) {
      const [pending] = await db.select({ id: verification.id }).from(verification).where(and(
        eq(verification.identifier, `${noncePrefix}${hash(existing)}`),
        gt(verification.expiresAt, new Date(now.getTime() + 60_000))
      )).limit(1);
      if (pending) {
        ctx.setHeader('Cache-Control', 'no-store');
        return ctx.json({ clientId, nonce: existing });
      }
    }

    const nonce = randomBytes(32).toString('hex');
    await db.insert(verification).values({
      id: randomUUID(),
      identifier: `${noncePrefix}${hash(nonce)}`,
      value: hash(nonce),
      expiresAt: new Date(now.getTime() + nonceLifetimeSeconds * 1000)
    });
    ctx.setCookie(cookieName, nonce, { ...cookieAttributes, maxAge: nonceLifetimeSeconds });
    ctx.setHeader('Cache-Control', 'no-store');
    return ctx.json({ clientId, nonce });
  });

  const signIn = createAuthEndpoint('/sign-in/google', {
    method: 'POST'
  }, async (ctx) => {
    const request = ctx.request;
    const headers = request?.headers ?? ctx.headers ?? new Headers();
    if (headers.get('origin') !== base.origin) {
      return fail('FORBIDDEN', 'GOOGLE_INVALID_ORIGIN', 'This sign-in request is not allowed.');
    }
    const contentType = headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') {
      return fail('BAD_REQUEST', 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
    }

    let body: unknown = ctx.body;
    if (body === undefined && request) {
      try {
        body = await request.clone().json();
      } catch {
        return fail('BAD_REQUEST', 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
      }
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return fail('BAD_REQUEST', 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
    }
    const input = body as Record<string, unknown>;
    if (
      Object.keys(input).some((key) => key !== 'idToken' && key !== 'mode')
      || typeof input.idToken !== 'string'
      || input.idToken.length === 0
      || input.idToken.length > 8192
      || (input.mode !== undefined && input.mode !== 'signin' && input.mode !== 'link')
    ) {
      return fail('BAD_REQUEST', 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
    }
    const linking = input.mode === 'link';
    const identity = await verify(input.idToken);
    const browserNonce = readCookie(headers, cookieName);
    if (!browserNonce || !identity.nonce || !equal(browserNonce, identity.nonce)) {
      return fail('UNAUTHORIZED', 'GOOGLE_INVALID_NONCE', 'Your Google sign-in request has expired. Please try again.');
    }

    const current = await getAuthoritativeSessionFromCtx(ctx);
    if (linking) {
      if (!current) {
        return fail('UNAUTHORIZED', 'GOOGLE_SIGN_IN_REQUIRED', 'Sign in to your Blinkera account before linking Google.');
      }
      const age = Date.now() - new Date(current.session.createdAt).getTime();
      if (age > 24 * 60 * 60 * 1000) {
        return fail('FORBIDDEN', 'GOOGLE_REAUTH_REQUIRED', 'Sign out and sign in again before linking your Google account.');
      }
    }

    const run = () => db.transaction(async (tx) => {
      // Serialize attempts for the same Google identity and email across all server instances.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`blinkera-google-sub:${identity.googleId}`}))`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`blinkera-google-email:${identity.email}`}))`);

      const [linked] = await tx.select().from(account).where(and(
        eq(account.providerId, 'google'),
        eq(account.accountId, identity.googleId)
      )).limit(1);

      let target: typeof user.$inferSelect | undefined;
      let outcome: 'created' | 'linked' | 'existing' = 'existing';

      if (linked) {
        [target] = await tx.select().from(user).where(eq(user.id, linked.userId)).for('update');
        if (!target) {
          return fail('CONFLICT', 'GOOGLE_ACCOUNT_CONFLICT', 'This Google account could not be linked. Please contact support.');
        }
        if (!target.emailVerified) {
          return fail('FORBIDDEN', 'GOOGLE_LOCAL_EMAIL_UNVERIFIED', 'Verify your existing Blinkera account email before using Google.');
        }
      } else {
        const matches = await tx.select().from(user)
          .where(sql`lower(${user.email}) = ${identity.email}`)
          .for('update');
        if (matches.length > 1) {
          return fail('CONFLICT', 'GOOGLE_ACCOUNT_CONFLICT', 'This Google account could not be linked. Please contact support.');
        }
        target = matches[0];
      }

      if (current && (!target || current.user.id !== target.id)) {
        return fail(
          'CONFLICT',
          'GOOGLE_SESSION_MISMATCH',
          linking
            ? 'Choose the Google account that uses the same email address as your Blinkera account.'
            : 'You are signed in to another Blinkera account. Sign out before using a different account.'
        );
      }

      if (target) {
        if (!linked) {
          if (!target.emailVerified) {
            return fail('FORBIDDEN', 'GOOGLE_LOCAL_EMAIL_UNVERIFIED', 'An account with this email already exists. Verify that account using your email code, then try Google again.');
          }
          const [otherGoogle] = await tx.select({ id: account.id }).from(account).where(and(
            eq(account.userId, target.id),
            eq(account.providerId, 'google')
          )).limit(1);
          if (otherGoogle) {
            return fail('CONFLICT', 'GOOGLE_ACCOUNT_CONFLICT', 'This Blinkera account is already linked to a different Google account.');
          }
          const provenBySession = Boolean(
            current
            && current.user.id === target.id
            && Date.now() - new Date(current.session.createdAt).getTime() <= 24 * 60 * 60 * 1000
          );
          if (!identity.authoritative && !provenBySession) {
            return fail('CONFLICT', 'GOOGLE_LINK_REQUIRED', 'An account with this email already exists. Sign in with your password, then link Google from your account settings.');
          }
          await tx.insert(account).values({
            id: randomUUID(),
            accountId: identity.googleId,
            providerId: 'google',
            userId: target.id,
            scope: 'openid email profile'
          });
          outcome = 'linked';
        }
      } else {
        if (linking) {
          return fail('CONFLICT', 'GOOGLE_SESSION_MISMATCH', 'Choose the Google account that uses the same email address as your Blinkera account.');
        }
        [target] = await tx.insert(user).values({
          id: randomUUID(),
          name: identity.name,
          email: identity.email,
          emailVerified: true,
          image: identity.image
        }).returning();
        if (!target) throw new Error('Google user could not be created.');
        await tx.insert(account).values({
          id: randomUUID(),
          accountId: identity.googleId,
          providerId: 'google',
          userId: target.id,
          scope: 'openid email profile'
        });
        outcome = 'created';
      }

      const consumed = await tx.delete(verification).where(and(
        eq(verification.identifier, `${noncePrefix}${hash(browserNonce)}`),
        gt(verification.expiresAt, new Date())
      )).returning({ id: verification.id });
      if (consumed.length !== 1) {
        return fail('UNAUTHORIZED', 'GOOGLE_INVALID_NONCE', 'Your Google sign-in request has expired. Please try again.');
      }

      const memberships = await tx.select({
        organizationId: member.organizationId,
        kind: organization.kind
      }).from(member)
        .innerJoin(organization, eq(member.organizationId, organization.id))
        .where(eq(member.userId, target.id))
        .orderBy(member.createdAt);
      const activeOrganizationId = (
        memberships.find((item) => item.kind === 'platform') ?? memberships[0]
      )?.organizationId ?? null;

      return { target, outcome, activeOrganizationId };
    });

    let result: Awaited<ReturnType<typeof run>>;
    try {
      try {
        result = await run();
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // A concurrent registration may have created the same email.
        result = await run();
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        return fail('CONFLICT', 'GOOGLE_ACCOUNT_CONFLICT', 'This account could not be linked. Please try again.');
      }
      throw error;
    }

    ctx.setCookie(cookieName, '', { ...cookieAttributes, maxAge: 0 });
    ctx.setHeader('Cache-Control', 'no-store');

    if (linking) {
      return ctx.json({ success: true, outcome: result.outcome });
    }

    const authUser = await ctx.context.internalAdapter.findUserById(result.target.id);
    if (!authUser) {
      return fail('UNAUTHORIZED', 'GOOGLE_INVALID_TOKEN', 'Google sign-in could not be verified. Please try again.');
    }
    const newSession = await ctx.context.internalAdapter.createSession(authUser.id);
    if (!newSession) {
      return fail('SERVICE_UNAVAILABLE', 'GOOGLE_SESSION_FAILED', 'Your session could not be created. Please try again.');
    }
    if (result.activeOrganizationId) {
      await db.update(session).set({ activeOrganizationId: result.activeOrganizationId })
        .where(eq(session.id, newSession.id));
    }
    if (current) {
      await ctx.context.internalAdapter.deleteSession(current.session.token);
    }
    await setSessionCookie(ctx, {
      session: { ...newSession, activeOrganizationId: result.activeOrganizationId },
      user: authUser
    });
    return ctx.json({ success: true, outcome: result.outcome });
  });

  return {
    id: 'blinkera-google-auth',
    endpoints: {
      googleSignInChallenge: challenge,
      signInGoogle: signIn
    },
    rateLimit: [
      { pathMatcher: (path: string) => path === '/sign-in/google', window: 10 * 60, max: 20 },
      { pathMatcher: (path: string) => path === '/google/challenge', window: 60, max: 30 }
    ]
  } satisfies BetterAuthPlugin;
}
