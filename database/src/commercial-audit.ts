import { desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizePlatformAction } from './access';
import { commercialAuditEvents } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function recordCommercialAuditEvent<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    actorUserId: string;
    eventKind: string;
    summary: string;
    conversationId?: string | null;
    agreementId?: string | null;
    commerceTransactionId?: string | null;
    proposalId?: string | null;
    payload?: Record<string, unknown>;
  }
) {
  const [row] = await db
    .insert(commercialAuditEvents)
    .values({
      eventKind: input.eventKind.slice(0, 60),
      conversationId: input.conversationId ?? null,
      agreementId: input.agreementId ?? null,
      commerceTransactionId: input.commerceTransactionId ?? null,
      proposalId: input.proposalId ?? null,
      actorUserId: input.actorUserId,
      summary: input.summary.slice(0, 500),
      payloadJson: JSON.stringify(input.payload ?? {})
    })
    .returning();

  return { status: 'ok' as const, event: row };
}

export async function listCommercialAuditEventsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; agreementId?: string; commerceTransactionId?: string; limit?: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  let query = db.select().from(commercialAuditEvents).$dynamic();
  if (input.agreementId) {
    query = query.where(eq(commercialAuditEvents.agreementId, input.agreementId));
  } else if (input.commerceTransactionId) {
    query = query.where(eq(commercialAuditEvents.commerceTransactionId, input.commerceTransactionId));
  }

  const rows = await query.orderBy(desc(commercialAuditEvents.createdAt)).limit(input.limit ?? 100);
  return { status: 'ok' as const, rows };
}
