import { NextResponse } from 'next/server';
import { z } from 'zod';
import { safePostAuthPath, signupIntentSchema } from '@blinkera/contracts/auth';
import { getAuth, getGoogleClientId } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';
import { resolvePostAuthDestination } from '@/lib/server/post-auth-routing';
import {
  SIGNUP_INTENT_COOKIE,
  organizationPathForIntent,
  readSignupIntent
} from '@/lib/server/signup-intent';

export const runtime = 'nodejs';

const maxBodyBytes = 16 * 1024;

const requestSchema = z.object({
  idToken: z.string().min(1).max(8192),
  mode: z.enum(['signin', 'link']).default('signin'),
  next: z.string().max(2048).optional(),
  intent: signupIntentSchema.optional()
}).strict();

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json(
    { code, message },
    { status, headers: { 'Cache-Control': 'no-store' } }
  );
}

async function readLimitedBody(request: Request): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    chunks.push(value);
    if (size > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

function mergeCookies(original: string | null, issued: string[]): string {
  const cookies = new Map<string, string>();
  for (const part of [...(original ?? '').split(';'), ...issued.map((value) => value.split(';')[0] ?? '')]) {
    const separator = part.indexOf('=');
    if (separator > 0) {
      cookies.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim());
    }
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
}

export async function POST(request: Request) {
  try {
    if (!getGoogleClientId()) {
      return errorResponse(503, 'GOOGLE_UNAVAILABLE', 'Google sign-in is not available.');
    }
    const contentType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') {
      return errorResponse(400, 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
    }
    const raw = await readLimitedBody(request);
    if (raw === null) {
      return errorResponse(413, 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
    }
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return errorResponse(400, 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
    }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(400, 'GOOGLE_INVALID_REQUEST', 'Invalid Google sign-in request.');
    }

    const auth = getAuth();
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    const forwarded = new Request(request.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ idToken: parsed.data.idToken, mode: parsed.data.mode })
    });
    const authenticated = await auth.handler(forwarded);
    const issued = authenticated.headers.getSetCookie();

    if (!authenticated.ok) {
      const responseHeaders = new Headers({ 'Cache-Control': 'no-store' });
      for (const cookie of issued) responseHeaders.append('Set-Cookie', cookie);
      const retryAfter = authenticated.headers.get('Retry-After') ?? authenticated.headers.get('X-Retry-After');
      if (retryAfter) responseHeaders.set('Retry-After', retryAfter);
      const failure = await authenticated.json().catch(() => null) as { code?: string; message?: string } | null;
      return NextResponse.json({
        code: authenticated.status === 429 ? 'GOOGLE_RATE_LIMITED' : failure?.code ?? 'GOOGLE_SIGN_IN_FAILED',
        message: authenticated.status >= 500
          ? 'Google sign-in is temporarily unavailable. Please try again later.'
          : failure?.message ?? 'Google sign-in failed. Please try again.'
      }, { status: authenticated.status, headers: responseHeaders });
    }

    const result = await authenticated.json() as { success: boolean; outcome: 'created' | 'linked' | 'existing' };
    let destination = '/account/preferences';
    let newUserIntent: z.infer<typeof signupIntentSchema> | null = null;

    if (parsed.data.mode === 'signin') {
      const sessionHeaders = new Headers(request.headers);
      sessionHeaders.set('cookie', mergeCookies(request.headers.get('cookie'), issued));
      const session = await auth.api.getSession({ headers: sessionHeaders });
      if (!session) {
        return errorResponse(500, 'GOOGLE_SESSION_FAILED', 'Your session could not be created. Please try again.');
      }
      const preferredPath = safePostAuthPath(parsed.data.next);
      if (result.outcome === 'created') {
        newUserIntent = parsed.data.intent ?? await readSignupIntent();
        destination = preferredPath
          ?? (newUserIntent ? organizationPathForIntent(newUserIntent) : '/account');
      } else {
        destination = await resolvePostAuthDestination({
          userId: session.user.id,
          emailVerified: Boolean(session.user.emailVerified),
          activeOrganizationId: session.session.activeOrganizationId,
          preferredPath
        });
      }
    }

    const response = NextResponse.json(
      { success: true, outcome: result.outcome, destination },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    for (const cookie of issued) response.headers.append('Set-Cookie', cookie);
    if (newUserIntent) {
      const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
      response.headers.append(
        'Set-Cookie',
        `${SIGNUP_INTENT_COOKIE}=${newUserIntent}; Path=/; Max-Age=${60 * 60 * 24 * 14}; HttpOnly; SameSite=Lax${secure}`
      );
    }
    return response;
  } catch (error) {
    logServerError('auth.google_sign_in_failed', 'google-auth', error);
    return errorResponse(500, 'GOOGLE_SIGN_IN_FAILED', 'Google sign-in failed. Please try again.');
  }
}
