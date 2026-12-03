import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { startDiscoveryAction } from '@/lib/server/discovery-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DiscoverStartPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('AiDiscovery');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return (
      <AuthShell area="marketing" title={t('title')} lede={t('verifyFirst')}>
        <Link href="/account" className="button primary">{t('openAccount')}</Link>
      </AuthShell>
    );
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{t('honesty')}</p>
      <form action={startDiscoveryAction} className="ops-req-form">
        <input type="hidden" name="locale" value={locale} />
        <label>
          <span>{t('ideaLabel')}</span>
          <textarea
            name="ideaText"
            rows={5}
            required
            minLength={8}
            maxLength={2000}
            placeholder={t('ideaPlaceholder')}
          />
        </label>
        <button className="primary" type="submit">{t('start')}</button>
      </form>
      <div className="dash-action-buttons mt-6">
        <Link href="/start" className="button ghost">{t('legacyGuide')}</Link>
      </div>
    </DashboardShell>
  );
}
