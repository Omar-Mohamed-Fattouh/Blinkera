import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getNotificationPreferences } from '@blinkera/database/notification-preferences';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { saveNotificationPreferencesAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function NotificationPreferencesPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login?next=%2Faccount%2Fpreferences');
    throw new Error('Unauthenticated');
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const prefs = await getNotificationPreferences(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId }
  );

  return (
    <DashboardShell
      area="hub"
      title={t('preferencesTitle')}
      lede={t('preferencesLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <section className="dash-panel language-settings-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="m-0 text-[1.05rem] text-ink">{t('languageSectionTitle')}</h2>
            <p className="muted m-0 mt-1 max-w-[48ch]">{t('languageSectionLede')}</p>
          </div>
          <LanguageSwitcher variant="settings" />
        </div>
      </section>

      <form action={saveNotificationPreferencesAction} className="journey-form dash-panel">
        <label>
          <input
            type="checkbox"
            name="inAppEnabled"
            value="1"
            defaultChecked={prefs.preferences.inAppEnabled}
          />{' '}
          {t('inAppNotifications')}
        </label>
        <label>
          <input
            type="checkbox"
            name="emailEnabled"
            value="1"
            defaultChecked={prefs.preferences.emailEnabled}
          />{' '}
          {t('emailNotifications')}
        </label>
        <p className="muted">{t('emailHonesty')}</p>
        <button type="submit" className="primary">{t('savePreferences')}</button>
      </form>
    </DashboardShell>
  );
}
