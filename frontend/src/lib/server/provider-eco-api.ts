import 'server-only';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { EcoValidationError } from '@blinkera/domain/provider-ecosystem';
import { ProviderEcoError, membershipOf, type EcoActor, type EcoDb } from '@blinkera/database/provider-ecosystem';
import { readActiveOrganization, readVerifiedAccount } from './organization-session';
import { logServerError } from './logger';

export class EcoHttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function ecoDb(): EcoDb {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL) as unknown as EcoDb;
}

export async function ecoActor(requestedOrganization?: string | null, optional = false): Promise<EcoActor | null> {
  const account = await readVerifiedAccount();
  if (account.status !== 'ready') {
    if (optional && (account.status === 'anonymous' || account.status === 'unverified')) return null;
    if (account.status === 'unavailable' || account.status === 'unconfigured') {
      throw new EcoHttpError(503, 'The authentication service is unavailable.');
    }
    throw new EcoHttpError(401, 'Sign in with a verified account to continue.');
  }
  const active = await readActiveOrganization();
  const organizationId = requestedOrganization || (active.status === 'ready' ? active.organizationId : null);
  if (requestedOrganization) {
    const membership = await membershipOf(ecoDb(), account.userId, requestedOrganization);
    if (!membership) throw new EcoHttpError(403, 'You do not have access to this organization.');
  }
  return { userId: account.userId, organizationId };
}

export function checkEcoOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site') throw new EcoHttpError(403, 'Cross-site requests are not allowed.');
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new EcoHttpError(403, 'Invalid request origin.');
    }
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host;
    if (originHost !== host) throw new EcoHttpError(403, 'Cross-site requests are not allowed.');
  }
}

export async function readEcoBody(request: Request, maxBytes: number): Promise<ArrayBuffer> {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > maxBytes) throw new EcoHttpError(413, 'The request is too large.');
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new EcoHttpError(413, 'The request is too large.');
    }
    chunks.push(value);
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result.buffer;
}

export async function readEcoJson(request: Request): Promise<unknown> {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    throw new EcoHttpError(415, 'Expected a JSON request.');
  }
  const body = await readEcoBody(request, 512 * 1024);
  try {
    return JSON.parse(new TextDecoder().decode(body)) as unknown;
  } catch {
    throw new EcoHttpError(400, 'Invalid JSON request.');
  }
}

export function ecoJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function ecoError(error: unknown) {
  if (error instanceof EcoHttpError) return ecoJson({ error: error.message }, error.status);
  if (error instanceof ProviderEcoError) {
    const status = { forbidden: 403, not_found: 404, invalid: 400, conflict: 409, unavailable: 503 }[error.code];
    return ecoJson({ error: error.message, field: error.field }, status);
  }
  if (error instanceof EcoValidationError) {
    return ecoJson({ error: error.message, field: error.field }, 400);
  }
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return ecoJson({
      error: issue ? `${issue.path.length ? `${issue.path.join('.')}: ` : ''}${issue.message}` : 'Invalid input.',
      field: issue?.path.join('.')
    }, 400);
  }
  const code = (error as { code?: string; cause?: { code?: string } } | null)?.code
    ?? (error as { cause?: { code?: string } } | null)?.cause?.code;
  if (code === '23505') return ecoJson({ error: 'This record already exists.' }, 409);
  if (code === '23503') return ecoJson({ error: 'A related record is missing or still in use.' }, 409);
  if (code === '23514' || code === '22P02' || code === '22001' || code === '22003') {
    return ecoJson({ error: 'Some of the submitted values are invalid.' }, 400);
  }
  const requestId = randomUUID();
  logServerError('provider_ecosystem.request_failed', requestId, error);
  return ecoJson({ error: 'The request could not be completed. Please try again.', requestId }, 500);
}
