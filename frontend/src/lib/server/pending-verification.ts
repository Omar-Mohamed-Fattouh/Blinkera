import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { safePostAuthPath, signupIntentSchema } from '@blinkera/contracts/auth';
import { parseAuthEnvironment } from '@blinkera/config/env';

const COOKIE = 'blinkera_pending_verification';
const lifetimeSeconds = 60 * 60;

const pendingSchema = z.object({
  email: z.email().max(254),
  intent: signupIntentSchema.nullable(),
  next: z.string().max(2048).nullable(),
  delivery: z.enum(['sent', 'failed', 'local', 'unknown']),
  expiresAt: z.number()
}).strict();

export type PendingVerification = z.infer<typeof pendingSchema>;

function signature(payload: string): string {
  const secret = parseAuthEnvironment(process.env).BETTER_AUTH_SECRET;
  return createHmac('sha256', secret)
    .update(`blinkera-pending-verification:${payload}`)
    .digest('base64url');
}

export async function readPendingVerification(): Promise<PendingVerification | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw || raw.length > 4000) return null;
  const parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payload, signed] = parts;
  const expected = Buffer.from(signature(payload));
  const actual = Buffer.from(signed);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const parsed = pendingSchema.safeParse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')));
    if (!parsed.success || parsed.data.expiresAt <= Date.now()) return null;
    const next = safePostAuthPath(parsed.data.next ?? undefined);
    return {
      ...parsed.data,
      next: next && !isVerificationPath(next) ? next : null
    };
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

function isVerificationPath(path: string): boolean {
  return path === '/register/check-email' || path === '/account/verify-email';
}

export async function writePendingVerification(
  input: Omit<PendingVerification, 'expiresAt'>
): Promise<void> {
  const next = safePostAuthPath(input.next ?? undefined);
  const value = pendingSchema.parse({
    ...input,
    email: input.email.trim().toLowerCase(),
    next: next && !isVerificationPath(next) ? next : null,
    expiresAt: Date.now() + lifetimeSeconds * 1000
  });
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
  const jar = await cookies();
  jar.set(COOKIE, `${payload}.${signature(payload)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: lifetimeSeconds
  });
}

export async function clearPendingVerification(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}
