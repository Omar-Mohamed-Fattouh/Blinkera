import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPaymentDb = PgDatabase<PgQueryResultHKT, any, any>;

export const CREATION_LEASE_MS = 2 * 60 * 1000;

export function paymentScopeKey(input: {
  projectId?: string | null;
  purpose?: string | null;
  platformInvoiceId?: string | null;
  id?: string;
}): string {
  if (input.projectId && input.purpose === 'BUYER_SERVICE_FEE') {
    return `platform-payment:project:${input.projectId}`;
  }
  if (input.platformInvoiceId) {
    return `platform-payment:invoice:${input.platformInvoiceId}`;
  }
  return `platform-payment:intent:${input.id ?? 'unknown'}`;
}

export async function lockPaymentScope(db: AnyPaymentDb, key: string): Promise<void> {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}

export async function tryLockPaymentScope(db: AnyPaymentDb, key: string): Promise<boolean> {
  const result: unknown = await db.execute(
    sql`select pg_try_advisory_xact_lock(hashtext(${key})) as locked`
  );
  const rows = Array.isArray(result)
    ? result
    : (result as { rows?: unknown[] } | null)?.rows ?? [];
  const first = rows[0] as { locked?: boolean } | undefined;
  return first?.locked === true;
}

export function parseSnapshot(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

export type StripeCreationSnapshot = {
  mode: 'test' | 'live';
  customerEmail?: string | null;
  successUrl?: string;
  cancelUrl?: string;
};

export function withStripeCreation(
  snapshot: string,
  creation: StripeCreationSnapshot
): string {
  return JSON.stringify({ ...parseSnapshot(snapshot), stripeCreation: creation });
}

export function readStripeCreation(snapshot: string | null | undefined): StripeCreationSnapshot | null {
  const value = parseSnapshot(snapshot).stripeCreation;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const creation = value as StripeCreationSnapshot;
  return creation.mode === 'test' || creation.mode === 'live' ? creation : null;
}

export function stripeObjectId(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'string') {
    return value.id;
  }
  return null;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPaymentUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value);
}

export function logPaymentError(code: string, details: Record<string, string | null | undefined> = {}) {
  // Do not log raw database errors: they can contain bound query parameters.
  console.error(`[platform-billing] ${code}`, details);
}
