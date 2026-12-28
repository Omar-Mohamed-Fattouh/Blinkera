import { pageMetadata } from '@/lib/seo';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function BillingSuccessPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ref?: string; session_id?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Billing');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const identity = await readDashboardIdentity();

  return (
    <DashboardShell
      area="hub"
      title={t('successTitle')}
      lede={t('successLede')}
      userName={identity?.userName ?? ''}
      userEmail={identity?.userEmail ?? ''}
      organizationName={identity?.organizationName}
      unreadNotificationCount={identity?.unreadNotificationCount ?? 0}
    >
      <FormMessage notice={t('successNotice')} />
      <section className="billing-hero-note">
        <CheckCircleIcon className="billing-icon" aria-hidden />
        <div>
          <p>{t('successBody')}</p>
          {query.ref ? (
            <p className="muted">
              {t('referenceLabel')}: {query.ref}
            </p>
          ) : null}
          <p className="muted">{t('webhookHint')}</p>
          <Link href="/billing" className="button primary">
            {t('backToBilling')}
          </Link>
        </div>
      </section>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/billing/success');
