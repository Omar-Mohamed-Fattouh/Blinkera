import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  bulkUpdateNotifications,
  countUnreadNotifications,
  deleteNotification,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
  setNotificationArchived,
  setNotificationPinned,
  snoozeNotification,
  type NotificationView
} from '@blinkera/database/notifications';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import { emitRealtimeEvent } from '@/lib/server/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function db() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

const VALID_VIEWS = new Set<NotificationView>(['inbox', 'unread', 'saved', 'snoozed', 'archived']);

export async function GET(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawView = url.searchParams.get('view') as NotificationView | null;
  const view: NotificationView = rawView && VALID_VIEWS.has(rawView) ? rawView : 'inbox';
  const rawLimit = Number(url.searchParams.get('limit') ?? '80');
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.round(rawLimit)), 120) : 80;

  try {
    const result = await listUserNotifications(db(), {
      userId: access.userId,
      limit,
      view
    });
    return NextResponse.json({
      rows: result.rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        title: r.title,
        body: r.body,
        href: r.href,
        priority: r.priority,
        actorName: r.actorName,
        actorAvatarUrl: r.actorAvatarUrl,
        readAt: r.readAt ? r.readAt.toISOString() : null,
        archivedAt: r.archivedAt ? r.archivedAt.toISOString() : null,
        snoozedUntil: r.snoozedUntil ? r.snoozedUntil.toISOString() : null,
        pinnedAt: r.pinnedAt ? r.pinnedAt.toISOString() : null,
        groupKey: r.groupKey,
        metadata: r.metadata,
        createdAt: r.createdAt.toISOString()
      })),
      unreadCount: result.unreadCount,
      counts: result.counts
    });
  } catch (error) {
    logServerError('api.notifications.get_failed', 'account', error);
    return NextResponse.json({ error: 'Failed to load notifications.' }, { status: 500 });
  }
}

const patchSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('mark_all_read') }),
  z.object({ action: z.literal('mark_read'), notificationId: z.uuid() }),
  z.object({ action: z.literal('mark_unread'), notificationId: z.uuid() }),
  z.object({ action: z.literal('pin'), notificationId: z.uuid() }),
  z.object({ action: z.literal('unpin'), notificationId: z.uuid() }),
  z.object({ action: z.literal('archive'), notificationId: z.uuid() }),
  z.object({ action: z.literal('unarchive'), notificationId: z.uuid() }),
  z.object({
    action: z.literal('snooze'),
    notificationId: z.uuid(),
    preset: z.enum(['1h', 'tomorrow', 'next_week', 'clear'])
  }),
  z.object({ action: z.literal('delete'), notificationId: z.uuid() }),
  z.object({
    action: z.literal('bulk'),
    bulkAction: z.enum([
      'mark_read',
      'mark_unread',
      'archive',
      'unarchive',
      'pin',
      'unpin',
      'delete'
    ]),
    notificationIds: z.array(z.uuid()).min(1).max(100)
  })
]);

function resolveSnoozePreset(preset: '1h' | 'tomorrow' | 'next_week' | 'clear'): Date | null {
  if (preset === 'clear') return null;
  const now = new Date();
  if (preset === '1h') {
    return new Date(now.getTime() + 60 * 60 * 1000);
  }
  if (preset === 'tomorrow') {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return d;
  }
  const d = new Date(now);
  d.setDate(d.getDate() + 7);
  d.setHours(9, 0, 0, 0);
  return d;
}

export async function PATCH(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid notification action.' }, { status: 400 });
  }

  try {
    const database = db();
    const data = parsed.data;

    switch (data.action) {
      case 'mark_all_read':
        await markAllNotificationsRead(database, { userId: access.userId });
        break;
      case 'mark_read':
        await markNotificationRead(database, {
          userId: access.userId,
          notificationId: data.notificationId
        });
        break;
      case 'mark_unread':
        await markNotificationUnread(database, {
          userId: access.userId,
          notificationId: data.notificationId
        });
        break;
      case 'pin':
        await setNotificationPinned(database, {
          userId: access.userId,
          notificationId: data.notificationId,
          pinned: true
        });
        break;
      case 'unpin':
        await setNotificationPinned(database, {
          userId: access.userId,
          notificationId: data.notificationId,
          pinned: false
        });
        break;
      case 'archive':
        await setNotificationArchived(database, {
          userId: access.userId,
          notificationId: data.notificationId,
          archived: true
        });
        break;
      case 'unarchive':
        await setNotificationArchived(database, {
          userId: access.userId,
          notificationId: data.notificationId,
          archived: false
        });
        break;
      case 'snooze':
        await snoozeNotification(database, {
          userId: access.userId,
          notificationId: data.notificationId,
          snoozedUntil: resolveSnoozePreset(data.preset)
        });
        break;
      case 'delete':
        await deleteNotification(database, {
          userId: access.userId,
          notificationId: data.notificationId
        });
        break;
      case 'bulk':
        await bulkUpdateNotifications(database, {
          userId: access.userId,
          notificationIds: data.notificationIds,
          action: data.bulkAction
        });
        break;
    }

    const unreadCount = await countUnreadNotifications(database, { userId: access.userId });
    emitRealtimeEvent({
      type: 'notification:updated',
      recipientUserIds: [access.userId]
    });
    return NextResponse.json({ ok: true, unreadCount });
  } catch (error) {
    logServerError('api.notifications.patch_failed', 'account', error);
    return NextResponse.json({ error: 'Failed to update notifications.' }, { status: 500 });
  }
}
