import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx } from 'better-auth/api';
import { and, eq, inArray, like, lt, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { verification } from '@blinkera/database/schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

const prefix = 'blinkera-auth-rate:';
const windowSeconds = 10 * 60;

type Environment = Readonly<Record<string, string | undefined>>;

export function trustedAuthIpHeader(env: Environment = process.env): string | null {
  const configured = env.AUTH_TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (configured && /^[a-z0-9-]+$/.test(configured)) {
    return configured;
  }
  // Vercel overwrites this header at its edge.
  if (env.VERCEL === '1') {
    return 'x-vercel-forwarded-for';
  }
  return null;
}

function normalizeIp(value: string): string | null {
  const ip = value.trim();
  const version = isIP(ip);
  if (version === 4) return ip;
  if (version !== 6) return null;
  const lower = ip.toLowerCase();
  if (lower.startsWith('::ffff:') && isIP(lower.slice(7)) === 4) {
    return lower.slice(7);
  }
  try {
    const canonical = new URL(`http://[${lower.split('%')[0]}]`).hostname.slice(1, -1);
    const [left = '', right] = canonical.split('::');
    const leftParts = left ? left.split(':') : [];
    const rightParts = right ? right.split(':') : [];
    const parts = right === undefined
      ? leftParts
      : [...leftParts, ...Array<string>(Math.max(0, 8 - leftParts.length - rightParts.length)).fill('0'), ...rightParts];
    return `${parts.slice(0, 4).map((part) => parseInt(part || '0', 16).toString(16)).join(':')}::/64`;
  } catch {
    return null;
  }
}

export function trustedAuthClientIp(headers: Headers | undefined, env: Environment = process.env): string | null {
  const header = trustedAuthIpHeader(env);
  if (!headers || !header) return null;
  const value = headers.get(header);
  if (!value || value.includes(',')) return null;
  return normalizeIp(value);
}

type Bucket = {
  key: string;
  max: number;
  windowSeconds: number;
};

type Decision = {
  allowed: boolean;
  retryAfter: number;
};

type Rule = {
  group: string;
  accountMax: number;
  ipMax: number;
  session?: boolean;
};

const rules = new Map<string, Rule>();
function add(paths: string[], rule: Rule) {
  for (const path of paths) rules.set(path, rule);
}

add(['/sign-in/email'], { group: 'sign-in', accountMax: 15, ipMax: 100 });
add(['/sign-up/email'], { group: 'sign-up', accountMax: 8, ipMax: 30 });
add([
  '/email-otp/send-verification-otp',
  '/send-verification-email',
  '/request-password-reset',
  '/email-otp/request-password-reset',
  '/forget-password/email-otp',
  '/email-otp/request-email-change',
  '/change-email'
], { group: 'send-email', accountMax: 8, ipMax: 60 });
add([
  '/email-otp/check-verification-otp',
  '/email-otp/verify-email',
  '/sign-in/email-otp',
  '/email-otp/reset-password',
  '/email-otp/change-email',
  '/verify-email'
], { group: 'verify', accountMax: 15, ipMax: 100 });
add(['/reset-password'], { group: 'reset-password', accountMax: 10, ipMax: 60 });
add(['/change-password', '/verify-password'], { group: 'password-check', accountMax: 15, ipMax: 100, session: true });
add(['/organization/invite-member'], { group: 'invitation', accountMax: 30, ipMax: 100, session: true });
add(['/sign-in/google', '/sign-in/social'], { group: 'social-sign-in', accountMax: 30, ipMax: 100 });

export function isCentrallyLimitedAuthPath(path: string): boolean {
  return rules.has(path);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function createAuthRateLimiter<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(options: {
  db: Database<TQueryResult, TFullSchema, TSchema>;
  secret: string;
  enabled?: boolean;
}) {
  const { db } = options;
  const enabled = options.enabled ?? true;
  let lastCleanup = 0;
  const httpMemory = new Map<string, { count: number; expiresAt: number }>();

  const keyFor = (scope: string, value: string) =>
    `${prefix}${createHmac('sha256', options.secret).update(`${scope}\0${value}`).digest('hex')}`;

  async function consume(buckets: Bucket[]): Promise<Decision> {
    const unique = [...new Map(buckets.map((bucket) => [bucket.key, bucket])).values()]
      .sort((a, b) => a.key.localeCompare(b.key));
    if (unique.length === 0) return { allowed: true, retryAfter: 0 };

    const decision = await db.transaction(async (tx) => {
      for (const bucket of unique) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${bucket.key}))`);
      }
      const now = new Date();
      const rows = await tx
        .select()
        .from(verification)
        .where(inArray(verification.id, unique.map((bucket) => bucket.key)));
      const existing = new Map(rows.map((row) => [row.id, row]));

      let retryAfter = 0;
      for (const bucket of unique) {
        const row = existing.get(bucket.key);
        if (row && row.expiresAt.getTime() > now.getTime() && Number(row.value) >= bucket.max) {
          retryAfter = Math.max(retryAfter, Math.ceil((row.expiresAt.getTime() - now.getTime()) / 1000));
        }
      }
      if (retryAfter > 0) {
        return { allowed: false, retryAfter };
      }

      for (const bucket of unique) {
        const row = existing.get(bucket.key);
        const active = row && row.expiresAt.getTime() > now.getTime();
        const value = String(active ? Number(row.value) + 1 : 1);
        const expiresAt = active ? row.expiresAt : new Date(now.getTime() + bucket.windowSeconds * 1000);
        if (row) {
          await tx.update(verification)
            .set({ value, expiresAt, updatedAt: now })
            .where(eq(verification.id, bucket.key));
        } else {
          await tx.insert(verification).values({
            id: bucket.key,
            identifier: bucket.key,
            value,
            expiresAt,
            createdAt: now,
            updatedAt: now
          });
        }
      }
      return { allowed: true, retryAfter: 0 };
    });

    if (Date.now() - lastCleanup > 60_000) {
      lastCleanup = Date.now();
      // Cleanup only limiter records; failure to prune must not reject a valid request.
      try {
        await db.delete(verification).where(and(
          like(verification.identifier, `${prefix}%`),
          lt(verification.expiresAt, new Date())
        ));
      } catch {
        console.error(JSON.stringify({ level: 'error', event: 'auth.rate_limit_cleanup_failed' }));
      }
    }
    return decision;
  }

  function reject(decision: Decision): never {
    throw new APIError(
      'TOO_MANY_REQUESTS',
      {
        code: 'AUTH_RATE_LIMITED',
        message: 'Too many attempts. Please wait a few minutes and try again.'
      },
      new Headers({ 'Retry-After': String(decision.retryAfter), 'X-Retry-After': String(decision.retryAfter) })
    );
  }

  const before = createAuthMiddleware(async (ctx) => {
    if (!enabled) return;
    const path = (ctx.path ?? '').replace(/\/+$/, '') || '/';
    const rule = rules.get(path);
    if (!rule) return;

    const body = ctx.body && typeof ctx.body === 'object' ? ctx.body as Record<string, unknown> : {};
    const headers = ctx.headers ?? ctx.request?.headers;
    const buckets: Bucket[] = [];
    const identifiers = new Set<string>();

    for (const field of ['email', 'newEmail']) {
      const email = text(body[field]).toLowerCase();
      if (email) identifiers.add(`email:${email}`);
    }
    if (path === '/reset-password') {
      const token = text(body.token);
      if (token) identifiers.add(`token:${token}`);
    }
    if (rule.session && headers) {
      const current = await getAuthoritativeSessionFromCtx(ctx);
      if (current?.user?.id) {
        // Limit authenticated operations by the acting user, including invitations.
        if (path !== '/organization/invite-member') identifiers.clear();
        identifiers.add(`user:${current.user.id}`);
      }
    }

    for (const identifier of identifiers) {
      buckets.push({
        key: keyFor(`${rule.group}:account`, identifier),
        max: rule.accountMax,
        windowSeconds
      });
    }
    const ip = trustedAuthClientIp(headers);
    if (ip) {
      buckets.push({
        key: keyFor(`${rule.group}:ip`, ip),
        max: rule.ipMax,
        windowSeconds
      });
    }

    const decision = await consume(buckets);
    if (!decision.allowed) reject(decision);
  });

  return {
    before,
    /** Covers automatic emails sent during sign-up and sign-in as well as explicit requests. */
    async checkEmailDelivery(recipient: string, purpose: string) {
      if (!enabled) return;
      const decision = await consume([{
        key: keyFor(`email-delivery:${purpose}`, recipient.trim().toLowerCase()),
        max: 10,
        windowSeconds
      }]);
      if (!decision.allowed) reject(decision);
    },
    async consumeHttp(key: string, rule: { window: number; max: number }) {
      const separator = key.indexOf('|');
      const ip = separator >= 0 ? key.slice(0, separator) : '';
      const path = separator >= 0 ? key.slice(separator + 1) : key;
      const unknownIp = !trustedAuthIpHeader() || ip === 'no-trusted-ip';
      let max = rule.max;
      if (unknownIp) {
        // Do not put every user into one restrictive shared bucket.
        // Sensitive endpoints remain limited per account by the central hook.
        if (isCentrallyLimitedAuthPath(path)) {
          return { allowed: true, retryAfter: null };
        }
        max = Math.max(rule.max, 600);
      }

      const now = Date.now();
      let entry = httpMemory.get(key);
      if (!entry || entry.expiresAt <= now) {
        if (httpMemory.size >= 10_000) {
          for (const [storedKey, stored] of httpMemory) {
            if (stored.expiresAt <= now) httpMemory.delete(storedKey);
          }
          if (httpMemory.size >= 10_000) {
            const oldest = httpMemory.keys().next().value;
            if (oldest !== undefined) httpMemory.delete(oldest);
          }
        }
        entry = { count: 0, expiresAt: now + rule.window * 1000 };
        httpMemory.set(key, entry);
      }
      if (entry.count >= max) {
        return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)) };
      }
      entry.count += 1;
      return { allowed: true, retryAfter: null };
    }
  };
}
