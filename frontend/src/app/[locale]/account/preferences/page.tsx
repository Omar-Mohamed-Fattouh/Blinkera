import { pageMetadata } from '@/lib/seo';
import {
  BellAlertIcon,
  BellSlashIcon,
  GlobeAltIcon,
  KeyIcon,
  UserCircleIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getNotificationPreferences } from '@blinkera/database/notification-preferences';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import {
  ExecutiveCard,
  ExecutiveHero,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { saveNotificationPreferencesAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { and, eq } from 'drizzle-orm';
import { account } from '@blinkera/database/schema';
import { getGoogleClientId } from '@/lib/server/auth';
import { GoogleSignIn } from '@/components/GoogleSignIn';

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

  const googleClientId = getGoogleClientId();
  const linkedGoogle = googleClientId
    ? await getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL)
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, access.userId), eq(account.providerId, 'google')))
      .limit(1)
    : [];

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
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Workspace Preferences"
        title={t('preferencesTitle')}
        subtitle={t('preferencesLede')}
        actions={
          <>
            <Link
              href="/account/profile"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <UserCircleIcon className="h-4 w-4" />
              <span>My profile</span>
            </Link>
            <Link
              href="/account/password"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <KeyIcon className="h-4 w-4" />
              <span>Security</span>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          <ExecutiveCard
            title={t('languageSectionTitle')}
            subtitle={t('languageSectionLede')}
            icon={<GlobeAltIcon className="h-5 w-5" />}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 py-3.5">
              <div>
                <div className="text-sm font-semibold text-slate-900">Display Language & Direction</div>
                <div className="text-xs text-slate-500">
                  Instantly switches interface labels and RTL/LTR layout across your workspace.
                </div>
              </div>
              <LanguageSwitcher variant="settings" />
            </div>
          </ExecutiveCard>

          <ExecutiveCard
            title="Notification Delivery Channels"
            subtitle="Control global delivery channels across proposals, agreements, billing, and security alerts."
            icon={<BellAlertIcon className="h-5 w-5" />}
          >
            <form action={saveNotificationPreferencesAction} className="space-y-4">
              <label className="flex items-start gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 cursor-pointer hover:border-[#18442e]/40 transition">
                <input
                  type="checkbox"
                  name="inAppEnabled"
                  value="1"
                  defaultChecked={prefs.preferences.inAppEnabled}
                  className="mt-0.5 h-4 w-4 accent-[#18442e]"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{t('inAppNotifications')}</span>
                    <StatusPill
                      label={prefs.preferences.inAppEnabled ? 'Enabled' : 'Paused'}
                      tone={prefs.preferences.inAppEnabled ? 'emerald' : 'slate'}
                    />
                  </div>
                  <p className="mt-0.5 mb-0 text-xs text-slate-500">
                    Real-time notification center updates, topbar bell badge, and live desktop toast alerts.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 cursor-pointer hover:border-[#18442e]/40 transition">
                <input
                  type="checkbox"
                  name="emailEnabled"
                  value="1"
                  defaultChecked={prefs.preferences.emailEnabled}
                  className="mt-0.5 h-4 w-4 accent-[#18442e]"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{t('emailNotifications')}</span>
                    <StatusPill
                      label={prefs.preferences.emailEnabled ? 'Enabled' : 'Paused'}
                      tone={prefs.preferences.emailEnabled ? 'emerald' : 'slate'}
                    />
                  </div>
                  <p className="mt-0.5 mb-0 text-xs text-slate-500">{t('emailHonesty')}</p>
                </div>
              </label>

              <div className="pt-2 flex justify-end">
                <button type="submit" className="primary !px-6">
                  {t('savePreferences')}
                </button>
              </div>
            </form>
          </ExecutiveCard>
        </div>

        <aside className="xl:col-span-4 space-y-5">
          {googleClientId ? (
            <ExecutiveCard
              title={locale === 'ar' ? 'تسجيل الدخول باستخدام Google' : 'Google sign-in'}
              subtitle={linkedGoogle.length > 0
                ? (locale === 'ar' ? 'حساب Google مرتبط بحسابك.' : 'Your Google account is linked.')
                : (locale === 'ar'
                  ? 'اربط حساب Google الذي يستخدم نفس البريد الإلكتروني.'
                  : 'Link the Google account that uses the same email address.')}
              icon={<KeyIcon className="h-5 w-5" />}
            >
              {linkedGoogle.length > 0 ? (
                <StatusPill tone="emerald" label={locale === 'ar' ? 'مرتبط' : 'Linked'} />
              ) : (
                <GoogleSignIn locale={locale} variant="link" />
              )}
            </ExecutiveCard>
          ) : null}
          <ExecutiveCard
            title="Granular Alert Matrix & Quiet Hours"
            subtitle="Configure per-category rules, sound alerts, browser push, and Do Not Disturb schedules."
            icon={<BellSlashIcon className="h-5 w-5" />}
          >
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200/75 bg-slate-50/60 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Quiet Hours</span>
                  <StatusPill
                    label={
                      prefs.preferences.quietHoursEnabled
                        ? `${prefs.preferences.quietHoursStart} – ${prefs.preferences.quietHoursEnd}`
                        : 'Off'
                    }
                    tone={prefs.preferences.quietHoursEnabled ? 'indigo' : 'slate'}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Sound Chime</span>
                  <StatusPill
                    label={prefs.preferences.soundEnabled ? 'On' : 'Muted'}
                    tone={prefs.preferences.soundEnabled ? 'emerald' : 'slate'}
                  />
                </div>
              </div>
              <Link href="/notifications" className="button primary w-full text-center">
                Open Notification Center
              </Link>
            </div>
          </ExecutiveCard>
        </aside>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/account/preferences');
