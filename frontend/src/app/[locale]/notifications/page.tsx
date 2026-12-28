import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  ensureUserOnboardingNotifications,
  listUserNotifications,
  type NotificationViewCounts
} from '@blinkera/database/notifications';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  NotificationsCenter,
  type SerializedNotification
} from '@/components/notifications/NotificationsCenter';
import { localizeNotification } from '@/lib/i18n/notification-arabic';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NotificationsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Notifications');
  const query = await searchParams;

  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const identity = await readDashboardIdentity();
  if (!identity || access.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('Account unavailable.');
  }

  let initialRows: SerializedNotification[] = [];
  let initialCounts: NotificationViewCounts = {
    inbox: 0,
    unread: 0,
    saved: 0,
    snoozed: 0,
    archived: 0
  };
  let unavailable = false;

  try {
    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    if (!identity.organizationId) {
      await ensureUserOnboardingNotifications(db, { userId: access.userId, locale }).catch(() => undefined);
    }
    const result = await listUserNotifications(
      db,
      { userId: access.userId, limit: 100, view: 'inbox' }
    );
    initialCounts = result.counts;
    initialRows = result.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      ...localizeNotification(t, locale, row),
      href: row.href,
      priority: row.priority,
      actorName: row.actorName,
      actorAvatarUrl: row.actorAvatarUrl,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
      snoozedUntil: row.snoozedUntil ? row.snoozedUntil.toISOString() : null,
      pinnedAt: row.pinnedAt ? row.pinnedAt.toISOString() : null,
      groupKey: row.groupKey,
      metadata: row.metadata,
      createdAt: row.createdAt.toISOString()
    }));
  } catch (error) {
    logServerError('notifications.list_failed', 'account', error);
    unavailable = true;
  }

  return (
    <DashboardShell
      area={identity.workspaceArea}
      staffMode={identity.staffMode}
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <NotificationsCenter
        initialRows={initialRows}
        initialCounts={initialCounts}
        locale={locale}
        unavailable={unavailable}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/notifications');
