import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserNotifications } from '@blinkera/database/notifications';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { notificationBody, notificationTitle } from '@/lib/i18n/notification-copy';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction
} from '@/lib/server/notification-actions';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { listUserOrganizations } from '@blinkera/database/access';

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

  let rows: Awaited<ReturnType<typeof listUserNotifications>>['rows'] = [];
  let unreadCount = 0;
  let unavailable = false;
  try {
    const result = await listUserNotifications(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId, limit: 50 }
    );
    rows = result.rows;
    unreadCount = result.unreadCount;
  } catch (error) {
    logServerError('notifications.list_failed', 'account', error);
    unavailable = true;
  }

  let shellArea: 'hub' | 'ops' | 'customer' | 'provider' = 'hub';
  let staffMode: 'ops' | 'ceo' | 'finance' | 'support' | undefined;
  try {
    const orgs = await listUserOrganizations(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId }
    );
    const platform = orgs.find((org) => org.kind === 'platform');
    if (platform) {
      shellArea = 'ops';
      staffMode = resolvePlatformStaffNavMode(platform.role);
    } else if (orgs.some((org) => org.kind === 'provider')) {
      shellArea = 'provider';
    } else if (orgs.some((org) => org.kind === 'customer')) {
      shellArea = 'customer';
    }
  } catch {
    shellArea = 'hub';
  }

  return (
    <DashboardShell
      area={shellArea}
      staffMode={staffMode}
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error auth-alert" role="alert">{t('unavailable')}</p> : null}
      {rows.length === 0 ? (
        <section className="dash-panel">
          <p className="m-0 text-muted">{t('empty')}</p>
        </section>
      ) : (
        <section className="dash-panel">
          {unreadCount > 0 ? (
            <form action={markAllNotificationsReadAction} className="mb-3">
              <button className="ghost" type="submit">{t('markAllRead')}</button>
            </form>
          ) : null}
          <ul className="dash-member-list">
            {rows.map((notification) => (
              <li key={notification.id}>
                <strong>{notificationTitle(t, notification.kind, notification.title)}</strong>
                <span>{notification.readAt ? t('read') : t('unread')}</span>
                <div className="mt-1">
                  {notificationBody(t, notification.kind, notification.body)}
                </div>
                <div className="actions mt-2">
                  <Link href={notification.href} className="button ghost">{t('open')}</Link>
                  {!notification.readAt ? (
                    <form action={markNotificationReadAction}>
                      <input type="hidden" name="notificationId" value={notification.id} />
                      <button className="ghost" type="submit">{t('markRead')}</button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DashboardShell>
  );
}
