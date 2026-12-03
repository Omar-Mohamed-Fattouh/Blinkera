import { desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizePlatformAction } from './access';
import { reconciliationRecords } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function listReconciliationRecordsForFinance<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit?: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(reconciliationRecords)
    .orderBy(desc(reconciliationRecords.createdAt))
    .limit(input.limit ?? 50);

  return { status: 'ok' as const, rows };
}

export async function createReconciliationException<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    source: string;
    externalReference: string;
    amount: string;
    currency: string;
    internalPaymentIntentId?: string | null;
    notes?: string;
    status?: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const source = input.source.trim().slice(0, 40);
  const externalReference = input.externalReference.trim().slice(0, 160);
  if (!source || !externalReference || !input.amount.trim()) {
    return { status: 'invalid' as const };
  }

  const [row] = await db
    .insert(reconciliationRecords)
    .values({
      source,
      externalReference,
      amount: input.amount.trim(),
      currency: (input.currency || 'EGP').toUpperCase().slice(0, 3),
      internalPaymentIntentId: input.internalPaymentIntentId || null,
      notes: (input.notes ?? '').trim().slice(0, 1000),
      status: (input.status ?? 'unmatched').slice(0, 32),
      createdByUserId: input.userId
    })
    .returning();

  return { status: 'ok' as const, record: row };
}

export async function resolveReconciliationRecord<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    recordId: string;
    status: 'matched' | 'resolved' | 'written_off';
    notes?: string;
    internalPaymentIntentId?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [existing] = await db
    .select()
    .from(reconciliationRecords)
    .where(eq(reconciliationRecords.id, input.recordId))
    .limit(1);
  if (!existing) {
    return { status: 'not_found' as const };
  }

  const [row] = await db
    .update(reconciliationRecords)
    .set({
      status: input.status,
      notes: input.notes !== undefined ? input.notes.trim().slice(0, 1000) : existing.notes,
      internalPaymentIntentId:
        input.internalPaymentIntentId !== undefined
          ? input.internalPaymentIntentId || null
          : existing.internalPaymentIntentId
    })
    .where(eq(reconciliationRecords.id, input.recordId))
    .returning();

  return { status: 'ok' as const, record: row };
}
