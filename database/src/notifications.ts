import { and, count, desc, eq, isNull } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { NotificationKind } from '@blinkera/domain/notifications';
import { member, notifications } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function createOrganizationNotifications<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    organizationId: string;
    kind: NotificationKind;
    title: string;
    body: string;
    href: string;
  }
) {
  const rows = await db
    .select({ userId: member.userId })
    .from(member)
    .where(eq(member.organizationId, input.organizationId));

  if (rows.length === 0) {
    return { status: 'none' as const };
  }

  await db.insert(notifications).values(rows.map((row) => ({
    recipientUserId: row.userId,
    organizationId: input.organizationId,
    kind: input.kind,
    title: input.title,
    body: input.body,
    href: input.href
  })));

  return { status: 'created' as const, count: rows.length };
}

export async function listUserNotifications<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number }
) {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.recipientUserId, input.userId))
    .orderBy(desc(notifications.createdAt))
    .limit(input.limit);

  const unreadCount = await countUnreadNotifications(db, { userId: input.userId });
  return { status: 'ok' as const, rows, unreadCount };
}

export async function countUnreadNotifications<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  const [row] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(
      eq(notifications.recipientUserId, input.userId),
      isNull(notifications.readAt)
    ));

  return Number(row?.value ?? 0);
}

export async function markNotificationRead<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; notificationId: string }
) {
  const [row] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(
      eq(notifications.id, input.notificationId),
      eq(notifications.recipientUserId, input.userId),
      isNull(notifications.readAt)
    ))
    .returning();

  return row
    ? { status: 'read' as const }
    : { status: 'not_found' as const };
}

export async function markAllNotificationsRead<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(
      eq(notifications.recipientUserId, input.userId),
      isNull(notifications.readAt)
    ));

  return { status: 'read' as const };
}
