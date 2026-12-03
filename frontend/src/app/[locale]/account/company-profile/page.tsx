import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getBuyerProfileSummary } from '@blinkera/database/buyer-profiles';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { saveBuyerProfileAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function CompanyProfilePage({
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
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity || active.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('No org');
  }

  const summary = await getBuyerProfileSummary(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId, organizationId: active.organizationId }
  );

  return (
    <DashboardShell
      area="customer"
      title={t('buyerProfileTitle')}
      lede={t('buyerProfileLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      userImage={identity.userImage}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {summary.status === 'ok' ? (
        <p className="muted">
          {t('projectsCount')}: {summary.projectCount} · {t('transactionsTitle')}: {summary.transactionCount}
        </p>
      ) : null}
      <form action={saveBuyerProfileAction} className="journey-form dash-panel mt-4">
        <div className="field">
          <label htmlFor="displayName">{t('displayName')}</label>
          <input
            id="displayName"
            name="displayName"
            required
            defaultValue={summary.status === 'ok' ? summary.profile?.displayName ?? identity.organizationName ?? '' : ''}
          />
        </div>
        <div className="field">
          <label htmlFor="industry">{t('industry')}</label>
          <input id="industry" name="industry" defaultValue={summary.status === 'ok' ? summary.profile?.industry ?? '' : ''} />
        </div>
        <div className="field">
          <label htmlFor="location">{t('location')}</label>
          <input id="location" name="location" defaultValue={summary.status === 'ok' ? summary.profile?.location ?? '' : ''} />
        </div>
        <div className="field">
          <label htmlFor="businessDescription">{t('businessDescription')}</label>
          <textarea
            id="businessDescription"
            name="businessDescription"
            rows={4}
            defaultValue={summary.status === 'ok' ? summary.profile?.businessDescription ?? '' : ''}
          />
        </div>
        <button type="submit" className="primary">{t('saveProfile')}</button>
      </form>
    </DashboardShell>
  );
}
