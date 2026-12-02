import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import {
  attributeFieldsForType,
  isProviderVerificationStatus,
  sanitizeProviderTypeAttributes,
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

function parseStoredAttributes(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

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

  const typeSlug = result.profile.providerTypeSlug;
  const attributeFields = attributeFieldsForType(typeSlug);
  const cleanedAttributes = sanitizeProviderTypeAttributes(
    typeSlug,
    parseStoredAttributes(result.profile.attributesJson)
  );
  const filledAttributes = attributeFields
    .map((field) => {
      const value = cleanedAttributes[field.key];
      return value ? { field, value } : null;
    })
    .filter((row): row is { field: (typeof attributeFields)[number]; value: string } => row != null);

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

      <h2>{t('typeDetails')}</h2>
      {filledAttributes.length === 0 ? (
        <p className="notice">{t('typeDetailsEmpty')}</p>
      ) : (
        <ul className="summary-list">
          {filledAttributes.map(({ field, value }) => (
            <li key={field.key}>
              <strong>{field.label}:</strong> {value}
            </li>
          ))}
        </ul>
      )}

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
      {result.reputation.reviewCount > 0 ? (
        <ul className="summary-list">
          {result.reputation.dimensions.quality != null ? (
            <li><strong>{t('dimQuality')}:</strong> {result.reputation.dimensions.quality}</li>
          ) : null}
          {result.reputation.dimensions.communication != null ? (
            <li><strong>{t('dimCommunication')}:</strong> {result.reputation.dimensions.communication}</li>
          ) : null}
          {result.reputation.dimensions.professionalism != null ? (
            <li><strong>{t('dimProfessionalism')}:</strong> {result.reputation.dimensions.professionalism}</li>
          ) : null}
          {result.reputation.dimensions.timeliness != null ? (
            <li><strong>{t('dimTimeliness')}:</strong> {result.reputation.dimensions.timeliness}</li>
          ) : null}
          {result.reputation.dimensions.value != null ? (
            <li><strong>{t('dimValue')}:</strong> {result.reputation.dimensions.value}</li>
          ) : null}
        </ul>
      ) : null}
      {result.reviews.length > 0 ? (
        <>
          <h3>{t('recentReviews')}</h3>
          <ul className="summary-list">
            {result.reviews.map((review) => (
              <li key={review.id}>
                <strong>{t('average')}: {review.rating}</strong>
                <span className="muted"> · {review.createdAt.toISOString().slice(0, 10)}</span>
                {review.body ? <div>{review.body}</div> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className="dash-action-buttons mt-6">
        <Link href="/support/new" className="button ghost">
          Support ticket
        </Link>
        <Link href="/providers" className="button ghost">{t('backDirectory')}</Link>
      </div>
    </AuthShell>
  );
}
