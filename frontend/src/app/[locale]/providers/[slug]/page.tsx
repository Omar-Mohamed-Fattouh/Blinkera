import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import {
  isProviderVerificationStatus,
  verificationBadgeLabel
} from '@blinkera/domain/provider-types';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getListedProviderBySlug } from '@blinkera/database/provider-public';
import { AuthShell } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { redirectLocalized } from '@/lib/server/locale-redirect';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function PublicProviderProfilePage({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProviderPublic');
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

  let result: Awaited<ReturnType<typeof getListedProviderBySlug>>;
  try {
    result = await getListedProviderBySlug(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { slug }
    );
  } catch (error) {
    logServerError('provider.public_read_failed', 'providers', error);
    return (
      <AuthShell area="marketing" title={t('title')} lede={t('unavailable')}>
        <p className="error">{t('unavailable')}</p>
      </AuthShell>
    );
  }

  if (result.status !== 'ok') {
    notFound();
  }

  return (
    <AuthShell area="marketing" title={result.name} lede={result.typeLabel ?? t('providerFallback')} wide>
      <ul className="summary-list">
        <li>
          <strong>{t('verification')}:</strong>{' '}
          {verificationBadgeLabel(
            isProviderVerificationStatus(result.profile.verificationStatus)
              ? result.profile.verificationStatus
              : 'unverified'
          )}
        </li>
        <li><strong>{t('serviceArea')}:</strong> {result.profile.serviceArea || t('none')}</li>
        <li><strong>{t('location')}:</strong> {[result.profile.hqCity, result.profile.hqCountry].filter(Boolean).join(', ') || t('none')}</li>
        {result.profile.websiteUrl ? (
          <li><strong>{t('website')}:</strong> <a href={result.profile.websiteUrl} className="text-link" rel="noreferrer">{result.profile.websiteUrl}</a></li>
        ) : null}
        <li><strong>{t('completeness')}:</strong> {result.profile.profileCompleteness}%</li>
      </ul>

      <h2>{t('about')}</h2>
      <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>{result.profile.summary}</p>

      <h2>{t('services')}</h2>
      <p>{result.categories.map((row) => row.label).join(', ') || t('none')}</p>
      {result.capabilities.length > 0 ? <p>{result.capabilities.join(', ')}</p> : null}

      <h2>{t('portfolio')}</h2>
      {result.portfolio.length === 0 ? <p className="notice">{t('portfolioEmpty')}</p> : (
        <ul className="summary-list">
          {result.portfolio.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <div>{item.summary}</div>
              {item.externalUrl ? (
                <a href={item.externalUrl} className="text-link" rel="noreferrer">{t('openLink')}</a>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <h2>{t('workHistory')}</h2>
      {result.workHistory.length === 0 ? (
        <p className="notice">{t('workHistoryEmpty')}</p>
      ) : (
        <ul className="summary-list">
          {result.workHistory.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <div>{item.customerVisibleSummary}</div>
            </li>
          ))}
        </ul>
      )}

      <h2>{t('reputation')}</h2>
      <p className="notice">{result.reputation.note}</p>
      <p className="muted">
        {t('reviews')}: {result.reputation.reviewCount}
        {result.reputation.averageRating != null
          ? ` · ${t('average')}: ${result.reputation.averageRating}`
          : ''}
      </p>

      <div className="dash-action-buttons mt-6">
        <Link href="/support/new" className="button ghost">
          Support ticket
        </Link>
        <Link href="/providers" className="button ghost">{t('backDirectory')}</Link>
      </div>
    </AuthShell>
  );
}
