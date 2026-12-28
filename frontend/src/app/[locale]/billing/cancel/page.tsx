import { pageMetadata } from '@/lib/seo';
import { XCircleIcon } from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function BillingCancelPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ref?: string }>;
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
      title={t('cancelTitle')}
      lede={t('cancelLede')}
      userName={identity?.userName ?? ''}
      userEmail={identity?.userEmail ?? ''}
      organizationName={identity?.organizationName}
      unreadNotificationCount={identity?.unreadNotificationCount ?? 0}
    >
      <section className="billing-hero-note">
        <XCircleIcon className="billing-icon" aria-hidden />
        <div>
          <p>{t('cancelBody')}</p>
          {query.ref ? (
            <p className="muted">
              {t('referenceLabel')}: {query.ref}
            </p>
          ) : null}
          <Link href="/billing" className="button primary">
            {t('backToBilling')}
          </Link>
        </div>
      </section>
    </DashboardShell>
  );
}
export const generateMetadata = pageMetadata('/billing/cancel');
