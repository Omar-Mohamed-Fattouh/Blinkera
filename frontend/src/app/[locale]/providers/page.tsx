import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listListedProviderProfiles } from '@blinkera/database/providers';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { categoryLabel } from '@/lib/i18n/marketplace-labels';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Signed-in directory of listed provider profiles (listing ≠ verification). */
export default async function ProvidersPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Provider');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('directoryTitle')} status={access.status} />;
  }

  let providers: Awaited<ReturnType<typeof listListedProviderProfiles>> = [];
  let unavailable = false;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    providers = await listListedProviderProfiles(database, { limit: 50 });
  } catch (error) {
    logServerError('provider.directory_failed', 'providers', error);
    unavailable = true;
  }

  return (
    <AuthShell area="marketing" title={t('directoryTitle')} lede={t('directoryLede')}>
      <FormMessage error={query.error} />
      {unavailable ? <ToastMessage kind="error">{t('directoryUnavailable')}</ToastMessage> : null}
      {providers.length === 0 ? (
        <p className="notice">{t('directoryEmpty')}</p>
      ) : (
        <ul className="summary-list">
          {providers.map((provider) => (
            <li key={provider.slug}>
              <strong>
                <Link href={`/providers/${provider.slug}`} className="text-link">{provider.name || (locale === 'ar' ? 'ملف المورد' : 'Provider profile')}</Link>
              </strong>
              <span className="muted"> · {provider.serviceArea}</span>
              {provider.providerTypeSlug ? (
                <div className="muted">
                  {provider.providerTypeSlug.replaceAll('-', ' ')}
                  {' · '}
                  {provider.verificationStatus.replaceAll('_', ' ')}
                </div>
              ) : null}
              <div>{provider.summary}</div>
              <div className="muted">
                {provider.categories.map((slug) => categoryLabel(tLabels, slug)).join(' · ')}
              </div>
              {provider.capabilities.length > 0 ? <div>{provider.capabilities.join(', ')}</div> : null}
            </li>
          ))}
        </ul>
      )}
    </AuthShell>
  );
}

export const generateMetadata = pageMetadata('/providers');
