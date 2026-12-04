import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  categoryLabel,
  providerProfileStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { unstable_rethrow } from 'next/navigation';
import { roleAllows } from '@blinkera/domain/authorization';
import { categoryCatalog } from '@blinkera/domain/categories';
import {
  employeeBands,
  providerTypeCatalog,
  verificationBadgeLabel,
  type ProviderVerificationStatus
} from '@blinkera/domain/provider-types';
import { isProviderProfileStatus, nextProviderProfileStatuses, type ProviderProfileStatus } from '@blinkera/domain/providers';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { syncProviderTypeCatalog } from '@blinkera/database/catalog';
import { getProviderProfile } from '@blinkera/database/providers';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import { saveProviderProfileAction, transitionProviderProfileAction } from '@/lib/server/workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type ProviderResult = Awaited<ReturnType<typeof getProviderProfile>> | { status: 'unavailable' };

export default async function ProviderProfilePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Provider');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} area="provider" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let result: ProviderResult;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    await syncProviderTypeCatalog(database);
    result = await getProviderProfile(database, {
      userId: access.userId,
      organizationId: access.organizationId
    });
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.read_failed', 'provider', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <DashboardShell
        area="provider"
        title={t('title')}
        lede={t('loadFailed')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="error" role="alert">{t('connectionHint')}</p>
      </DashboardShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <DashboardShell
        area="provider"
        title={t('title')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p><Link href="/account">{t('openAccount')}</Link></p>
      </DashboardShell>
    );
  }

  const profile = result.status === 'ok' ? result.profile : null;
  const providerTypeLabel = result.status === 'ok' ? result.providerTypeLabel : null;
  const currentStatus: ProviderProfileStatus | null = profile && isProviderProfileStatus(profile.status)
    ? profile.status
    : null;
  const verificationStatus = (profile?.verificationStatus ?? 'unverified') as ProviderVerificationStatus;
  const canManage = roleAllows(result.role, 'provider:manage');
  const selected = new Set(result.status === 'ok' ? result.categorySlugs : []);
  const categories = result.status === 'ok' ? result.categories : [];
  const capabilities = result.status === 'ok' ? result.capabilities : [];
  const transitions = currentStatus ? nextProviderProfileStatuses(currentStatus) : [];
  const completeness = profile?.profileCompleteness ?? 0;

  return (
    <DashboardShell
      area="provider"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <section className="dash-metrics" aria-label={t('progressLabel')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('completeness')}</p>
          <p className="dash-metric-value">{completeness}%</p>
          <p className="dash-metric-hint">{t('completenessHint')}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('verification')}</p>
          <p className="dash-metric-value" style={{ fontSize: '1.1rem' }}>{verificationBadgeLabel(verificationStatus)}</p>
          <p className="dash-metric-hint">{t('verificationHint')}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('directoryStatus')}</p>
          <p className="dash-metric-value" style={{ fontSize: '1.1rem' }}>
            {currentStatus
              ? providerProfileStatusLabel(tLabels, currentStatus)
              : t('notSaved')}
          </p>
          <p className="dash-metric-hint">{t('listingHint')}</p>
        </article>
      </section>

      {profile ? (
        <ul className="summary-list">
          <li><strong>{t('businessType')}:</strong> {providerTypeLabel ?? t('none')}</li>
          <li><strong>{t('serviceArea')}:</strong> {profile.serviceArea || t('none')}</li>
          <li>
            <strong>{t('categories')}:</strong>{' '}
            {categories.length > 0
              ? categories.map((slug) => categoryLabel(tLabels, slug)).join(' · ')
              : t('none')}
          </li>
          <li><strong>{t('capabilities')}:</strong> {capabilities.join(', ') || t('none')}</li>
        </ul>
      ) : (
        <p className="notice">{t('noProfile')}</p>
      )}

      <div className="dash-action-buttons">
        <Link className="button ghost" href="/support/new">
          Support ticket
        </Link>
        {canManage && transitions.length > 0
          ? transitions.map((status) => (
              <form key={status} action={transitionProviderProfileAction}>
                <input type="hidden" name="status" value={status} />
                {status === 'draft' ? (
                  <p className="notice">{t('unlistWarning')}</p>
                ) : null}
                <button className="ghost" type="submit">
                  {status === 'listed' ? t('listDirectory') : t('unlistDirectory')}
                </button>
              </form>
            ))
          : null}
      </div>

      {canManage ? (
        <form action={saveProviderProfileAction} className="provider-profile-form">
          <h2>{t('identityHeading')}</h2>
          <p className="notice">{t('identityLede')}</p>

          <label htmlFor="provider-type">
            <span>{t('businessType')}</span>
            <select
              id="provider-type"
              name="providerTypeSlug"
              defaultValue={profile?.providerTypeSlug ?? ''}
            >
              <option value="">{t('businessTypePlaceholder')}</option>
              {providerTypeCatalog.map((entry) => (
                <option key={entry.slug} value={entry.slug}>{entry.label}</option>
              ))}
            </select>
          </label>

          <label htmlFor="provider-legal-name">
            <span>{t('legalName')}</span>
            <input
              id="provider-legal-name"
              name="legalName"
              maxLength={160}
              defaultValue={profile?.legalName ?? ''}
            />
          </label>

          <label htmlFor="provider-website">
            <span>{t('website')}</span>
            <input
              id="provider-website"
              name="websiteUrl"
              type="url"
              maxLength={300}
              placeholder="https://"
              defaultValue={profile?.websiteUrl ?? ''}
            />
          </label>

          <div className="brief-overview">
            <label htmlFor="provider-country">
              <span>{t('hqCountry')}</span>
              <input
                id="provider-country"
                name="hqCountry"
                maxLength={80}
                defaultValue={profile?.hqCountry ?? ''}
              />
            </label>
            <label htmlFor="provider-city">
              <span>{t('hqCity')}</span>
              <input
                id="provider-city"
                name="hqCity"
                maxLength={120}
                defaultValue={profile?.hqCity ?? ''}
              />
            </label>
          </div>

          <div className="brief-overview">
            <label htmlFor="provider-year">
              <span>{t('yearEstablished')}</span>
              <input
                id="provider-year"
                name="yearEstablished"
                type="number"
                min={1800}
                max={new Date().getFullYear() + 1}
                defaultValue={profile?.yearEstablished ?? ''}
              />
            </label>
            <label htmlFor="provider-employees">
              <span>{t('employeeBand')}</span>
              <select
                id="provider-employees"
                name="employeeBand"
                defaultValue={profile?.employeeBand ?? ''}
              >
                <option value="">{t('employeeBandPlaceholder')}</option>
                {employeeBands.map((band) => (
                  <option key={band} value={band}>{band}</option>
                ))}
              </select>
            </label>
          </div>

          <h2>{t('servicesHeading')}</h2>
          <label htmlFor="provider-summary">
            <span>{t('summary')}</span>
            <textarea
              id="provider-summary"
              name="summary"
              required
              minLength={20}
              maxLength={800}
              rows={6}
              defaultValue={profile?.summary ?? ''}
            />
          </label>
          <label htmlFor="provider-area">
            <span>{t('serviceArea')}</span>
            <input
              id="provider-area"
              name="serviceArea"
              required
              minLength={2}
              maxLength={160}
              defaultValue={profile?.serviceArea ?? ''}
            />
          </label>
          <fieldset className="field">
            <legend>{t('categories')}</legend>
            <p className="muted">{t('categoriesHint')}</p>
            <div className="check-list">
              {categoryCatalog.map((category) => (
                <label key={category.slug}>
                  <input
                    type="checkbox"
                    name="categorySlugs"
                    value={category.slug}
                    defaultChecked={selected.has(category.slug)}
                  />
                  {category.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="provider-capabilities">
            <span>{t('capabilities')} <span className="muted">({t('capabilitiesHint')})</span></span>
            <textarea
              id="provider-capabilities"
              name="capabilities"
              maxLength={1600}
              rows={4}
              defaultValue={capabilities.join(', ')}
              placeholder={t('capabilitiesPlaceholder')}
            />
          </label>
          <button className="primary" type="submit">{t('saveDraft')}</button>
        </form>
      ) : (
        <p className="notice">{t('membersHint')}</p>
      )}
    </DashboardShell>
  );
}
