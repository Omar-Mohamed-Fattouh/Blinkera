import { eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { notificationPreferences } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function getNotificationPreferences<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, input: { userId: string }) {
  const [row] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, input.userId))
    .limit(1);

  return {
    status: 'ok' as const,
    preferences: row ?? {
      userId: input.userId,
      inAppEnabled: true,
      emailEnabled: false,
      updatedAt: new Date(0)
    }
  };
}

export async function upsertNotificationPreferences<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; inAppEnabled: boolean; emailEnabled: boolean }
) {
  const [row] = await db
    .insert(notificationPreferences)
    .values({
      userId: input.userId,
      inAppEnabled: input.inAppEnabled,
      emailEnabled: input.emailEnabled,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: {
        inAppEnabled: input.inAppEnabled,
        emailEnabled: input.emailEnabled,
        updatedAt: new Date()
      }
    })
    .returning();

  return { status: 'ok' as const, preferences: row };
}
