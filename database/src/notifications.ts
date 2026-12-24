import { and, count, desc, eq, gt, inArray, isNotNull, isNull, lte, ne, or } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { NotificationKind } from '@blinkera/domain/notifications';
import {
  notificationKindToCategory,
  parseNotificationMatrix
} from './notification-preferences';
import { member, notificationPreferences, notifications, user, userProfiles } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export type NotificationPriority = 'urgent' | 'high' | 'normal' | 'low';
export type NotificationView = 'inbox' | 'unread' | 'saved' | 'snoozed' | 'archived';

export type NotificationMetadata = {
  projectTitle?: string;
  amount?: string;
  currency?: string;
  statusLabel?: string;
  ctaLabel?: string;
};

export function inferNotificationPriority(kind: string): NotificationPriority {
  if (kind === 'dispute_updated') return 'urgent';
  if (
    kind === 'payment_updated' ||
    kind === 'payout_updated' ||
    kind === 'proposal_shortlisted' ||
    kind === 'chat_unlocked'
  ) {
    return 'high';
  }
  return 'normal';
}

function buildActorAvatarUrl(userId: string, storageKey: string | null | undefined): string | null {
  if (!storageKey) return null;
  const stamp = encodeURIComponent(storageKey.slice(-24));
  return `/api/account/avatar?userId=${encodeURIComponent(userId)}&v=${stamp}`;
}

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
    priority?: NotificationPriority;
    actorUserId?: string | null;
    groupKey?: string | null;
    metadata?: NotificationMetadata | null;
  }
) {
  const rows = await db
    .select({ userId: member.userId })
    .from(member)
    .where(eq(member.organizationId, input.organizationId));

  if (rows.length === 0) {
    return { status: 'none' as const, recipientUserIds: [] as string[] };
  }

  const userIds = rows.map((r) => r.userId);
  const prefRows = await db
    .select()
    .from(notificationPreferences)
    .where(inArray(notificationPreferences.userId, userIds));
  const prefByUser = new Map(prefRows.map((p) => [p.userId, p]));
  const category = notificationKindToCategory(input.kind);

  const eligibleUserIds = userIds.filter((uid) => {
    const pref = prefByUser.get(uid);
    if (!pref) return true;
    if (!pref.inAppEnabled) return false;
    const matrix = parseNotificationMatrix(pref.matrixJson);
    return matrix[category]?.inApp !== false;
  });

  if (eligibleUserIds.length === 0) {
    return { status: 'none' as const, recipientUserIds: [] as string[] };
  }

  const priority = input.priority ?? inferNotificationPriority(input.kind);
  const metadataJson = input.metadata ? JSON.stringify(input.metadata) : null;

  await db.insert(notifications).values(
    eligibleUserIds.map((uid) => ({
      recipientUserId: uid,
      organizationId: input.organizationId,
      kind: input.kind,
      title: input.title,
      body: input.body,
      href: input.href,
      priority,
      actorUserId: input.actorUserId ?? null,
      groupKey: input.groupKey ?? null,
      metadataJson
    }))
  );

  return { status: 'created' as const, count: eligibleUserIds.length, recipientUserIds: eligibleUserIds };
}

export type EnrichedNotificationRow = {
  id: string;
  recipientUserId: string;
  organizationId: string | null;
  kind: string;
  title: string;
  body: string;
  href: string;
  priority: NotificationPriority;
  actorUserId: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  readAt: Date | null;
  archivedAt: Date | null;
  snoozedUntil: Date | null;
  pinnedAt: Date | null;
  groupKey: string | null;
  metadata: NotificationMetadata | null;
  createdAt: Date;
};

export type NotificationViewCounts = {
  inbox: number;
  unread: number;
  saved: number;
  snoozed: number;
  archived: number;
};

function parseMetadata(raw: string | null): NotificationMetadata | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as NotificationMetadata;
  } catch {
    return null;
  }
}

export async function listUserNotifications<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number; view?: NotificationView }
): Promise<{
  status: 'ok';
  rows: EnrichedNotificationRow[];
  unreadCount: number;
  counts: NotificationViewCounts;
}> {
  const now = new Date();
  const view = input.view ?? 'inbox';

  const baseCondition = and(
    eq(notifications.recipientUserId, input.userId),
    ne(notifications.kind, 'conversation_message'),
    isNull(notifications.deletedAt)
  );

  const notSnoozed = or(
    isNull(notifications.snoozedUntil),
    lte(notifications.snoozedUntil, now)
  );

  const viewCondition = (() => {
    switch (view) {
      case 'unread':
        return and(baseCondition, isNull(notifications.archivedAt), isNull(notifications.readAt), notSnoozed);
      case 'saved':
        return and(baseCondition, isNotNull(notifications.pinnedAt));
      case 'snoozed':
        return and(baseCondition, gt(notifications.snoozedUntil, now));
      case 'archived':
        return and(baseCondition, isNotNull(notifications.archivedAt));
      case 'inbox':
      default:
        return and(baseCondition, isNull(notifications.archivedAt), notSnoozed);
    }
  })();

  const [rawRows, inboxCountRow, unreadCountRow, savedCountRow, snoozedCountRow, archivedCountRow] =
    await Promise.all([
      db
        .select({
          id: notifications.id,
          recipientUserId: notifications.recipientUserId,
          organizationId: notifications.organizationId,
          kind: notifications.kind,
          title: notifications.title,
          body: notifications.body,
          href: notifications.href,
          priority: notifications.priority,
          actorUserId: notifications.actorUserId,
          readAt: notifications.readAt,
          archivedAt: notifications.archivedAt,
          snoozedUntil: notifications.snoozedUntil,
          pinnedAt: notifications.pinnedAt,
          groupKey: notifications.groupKey,
          metadataJson: notifications.metadataJson,
          createdAt: notifications.createdAt,
          actorName: user.name,
          actorAvatarKey: userProfiles.avatarStorageKey
        })
        .from(notifications)
        .leftJoin(user, eq(user.id, notifications.actorUserId))
        .leftJoin(userProfiles, eq(userProfiles.userId, notifications.actorUserId))
        .where(viewCondition)
        .orderBy(desc(notifications.pinnedAt), desc(notifications.createdAt))
        .limit(input.limit),
      db
        .select({ value: count() })
        .from(notifications)
        .where(and(baseCondition, isNull(notifications.archivedAt), notSnoozed)),
      db
        .select({ value: count() })
        .from(notifications)
        .where(and(baseCondition, isNull(notifications.archivedAt), isNull(notifications.readAt), notSnoozed)),
      db
        .select({ value: count() })
        .from(notifications)
        .where(and(baseCondition, isNotNull(notifications.pinnedAt))),
      db
        .select({ value: count() })
        .from(notifications)
        .where(and(baseCondition, gt(notifications.snoozedUntil, now))),
      db
        .select({ value: count() })
        .from(notifications)
        .where(and(baseCondition, isNotNull(notifications.archivedAt)))
    ]);

  const counts: NotificationViewCounts = {
    inbox: Number(inboxCountRow[0]?.value ?? 0),
    unread: Number(unreadCountRow[0]?.value ?? 0),
    saved: Number(savedCountRow[0]?.value ?? 0),
    snoozed: Number(snoozedCountRow[0]?.value ?? 0),
    archived: Number(archivedCountRow[0]?.value ?? 0)
  };

  const rows: EnrichedNotificationRow[] = rawRows.map((r) => ({
    id: r.id,
    recipientUserId: r.recipientUserId,
    organizationId: r.organizationId,
    kind: r.kind,
    title: r.title,
    body: r.body,
    href: r.href,
    priority: (r.priority as NotificationPriority) ?? inferNotificationPriority(r.kind),
    actorUserId: r.actorUserId,
    actorName: r.actorName ?? null,
    actorAvatarUrl: r.actorUserId ? buildActorAvatarUrl(r.actorUserId, r.actorAvatarKey) : null,
    readAt: r.readAt,
    archivedAt: r.archivedAt,
    snoozedUntil: r.snoozedUntil,
    pinnedAt: r.pinnedAt,
    groupKey: r.groupKey,
    metadata: parseMetadata(r.metadataJson),
    createdAt: r.createdAt
  }));

  return { status: 'ok' as const, rows, unreadCount: counts.unread, counts };
}

export async function countUnreadNotifications<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  const now = new Date();
  const [row] = await db
    .select({ value: count() })
    .from(notifications)
    .where(
      and(
        eq(notifications.recipientUserId, input.userId),
        isNull(notifications.readAt),
        isNull(notifications.archivedAt),
        isNull(notifications.deletedAt),
        ne(notifications.kind, 'conversation_message'),
        or(isNull(notifications.snoozedUntil), lte(notifications.snoozedUntil, now))
      )
    );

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
    .where(
      and(
        eq(notifications.id, input.notificationId),
        eq(notifications.recipientUserId, input.userId),
        isNull(notifications.readAt)
      )
    )
    .returning();

  return row ? { status: 'read' as const } : { status: 'not_found' as const };
}

export async function markNotificationUnread<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; notificationId: string }
) {
  await db
    .update(notifications)
    .set({ readAt: null })
    .where(
      and(
        eq(notifications.id, input.notificationId),
        eq(notifications.recipientUserId, input.userId)
      )
    );
  return { status: 'ok' as const };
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
    .where(
      and(
        eq(notifications.recipientUserId, input.userId),
        isNull(notifications.readAt),
        isNull(notifications.deletedAt)
      )
    );

  return { status: 'read' as const };
}

export async function setNotificationPinned<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; notificationId: string; pinned: boolean }
) {
  await db
    .update(notifications)
    .set({ pinnedAt: input.pinned ? new Date() : null })
    .where(
      and(
        eq(notifications.id, input.notificationId),
        eq(notifications.recipientUserId, input.userId)
      )
    );
  return { status: 'ok' as const };
}

export async function setNotificationArchived<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; notificationId: string; archived: boolean }
) {
  await db
    .update(notifications)
    .set({
      archivedAt: input.archived ? new Date() : null,
      readAt: input.archived ? new Date() : undefined
    })
    .where(
      and(
        eq(notifications.id, input.notificationId),
        eq(notifications.recipientUserId, input.userId)
      )
    );
  return { status: 'ok' as const };
}

export async function snoozeNotification<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; notificationId: string; snoozedUntil: Date | null }
) {
  await db
    .update(notifications)
    .set({ snoozedUntil: input.snoozedUntil })
    .where(
      and(
        eq(notifications.id, input.notificationId),
        eq(notifications.recipientUserId, input.userId)
      )
    );
  return { status: 'ok' as const };
}

export async function deleteNotification<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; notificationId: string }
) {
  await db
    .update(notifications)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(notifications.id, input.notificationId),
        eq(notifications.recipientUserId, input.userId)
      )
    );
  return { status: 'ok' as const };
}

export type BulkNotificationAction =
  | 'mark_read'
  | 'mark_unread'
  | 'archive'
  | 'unarchive'
  | 'pin'
  | 'unpin'
  | 'delete';

export async function bulkUpdateNotifications<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; notificationIds: string[]; action: BulkNotificationAction }
) {
  if (input.notificationIds.length === 0) return { status: 'ok' as const };
  const now = new Date();
  const condition = and(
    eq(notifications.recipientUserId, input.userId),
    inArray(notifications.id, input.notificationIds)
  );

  switch (input.action) {
    case 'mark_read':
      await db.update(notifications).set({ readAt: now }).where(condition);
      break;
    case 'mark_unread':
      await db.update(notifications).set({ readAt: null }).where(condition);
      break;
    case 'archive':
      await db.update(notifications).set({ archivedAt: now, readAt: now }).where(condition);
      break;
    case 'unarchive':
      await db.update(notifications).set({ archivedAt: null }).where(condition);
      break;
    case 'pin':
      await db.update(notifications).set({ pinnedAt: now }).where(condition);
      break;
    case 'unpin':
      await db.update(notifications).set({ pinnedAt: null }).where(condition);
      break;
    case 'delete':
      await db.update(notifications).set({ deletedAt: now }).where(condition);
      break;
  }

  return { status: 'ok' as const };
}

/**
 * Idempotently creates the two personal onboarding notifications for a verified user
 * (no company required): (1) complete personal profile, (2) create first project.
 */
export async function ensureUserOnboardingNotifications<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    locale?: string;
  }
) {
  const profileKey = `onboarding:profile:${input.userId}`;
  const projectKey = `onboarding:project:${input.userId}`;
  const existing = await db
    .select({ groupKey: notifications.groupKey })
    .from(notifications)
    .where(
      and(
        eq(notifications.recipientUserId, input.userId),
        inArray(notifications.groupKey, [profileKey, projectKey])
      )
    );
  const existingKeys = new Set(existing.map((r) => r.groupKey));
  const isAr = (input.locale ?? 'en').toLowerCase().startsWith('ar');
  const toInsert: Array<typeof notifications.$inferInsert> = [];

  if (!existingKeys.has(profileKey)) {
    toInsert.push({
      recipientUserId: input.userId,
      organizationId: null,
      kind: 'requirement_clarification',
      title: isAr ? 'كمّل بياناتك الشخصية' : 'Complete your personal profile',
      body: isAr
        ? 'أضف اسمك الكامل وبيانات التواصل عشان فريق بلينكيرا يتواصل معاك بسهولة.'
        : 'Add your personal details and contact info so the Blinkera team can reach you.',
      href: '/account/profile',
      priority: 'high',
      groupKey: profileKey
    });
  }

  if (!existingKeys.has(projectKey)) {
    toInsert.push({
      recipientUserId: input.userId,
      organizationId: null,
      kind: 'opportunity_matched',
      title: isAr ? 'ابدأ أول مشروع ليك' : 'Create your first project',
      body: isAr
        ? 'اوصف احتياجك أو فكرتك عبر AI Discovery أو نموذج المشروع، وفريقنا هيرشحلك أفضل الموردين.'
        : 'Describe your business need via AI Discovery or the project form so we can match you with vetted providers.',
      href: '/projects/new',
      priority: 'high',
      groupKey: projectKey
    });
  }

  if (toInsert.length > 0) {
    await db.insert(notifications).values(toInsert);
  }

  return { status: 'ok' as const, inserted: toInsert.length };
}
