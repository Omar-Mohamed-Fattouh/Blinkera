import { getTranslations, setRequestLocale } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { categoryCatalog } from '@blinkera/domain/categories';
import {
  attributeFieldsForType,
  employeeBands,
  isProviderOnboardingStep,
  previousOnboardingStep,
  providerOnboardingSteps,
  providerTypeCatalog,
  type ProviderOnboardingStep
} from '@blinkera/domain/provider-types';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { syncProviderTypeCatalog } from '@blinkera/database/catalog';
import { getProviderProfile } from '@blinkera/database/providers';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { categoryLabel } from '@/lib/i18n/marketplace-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { saveOnboardingStepAction } from '@/lib/server/provider-workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderOnboardingPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ step?: string; error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProviderOnboarding');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;
  const step: ProviderOnboardingStep = isProviderOnboardingStep(query.step ?? '')
    ? (query.step as ProviderOnboardingStep)
    : 'identity';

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

  let profileResult: Awaited<ReturnType<typeof getProviderProfile>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    await syncProviderTypeCatalog(database);
    profileResult = await getProviderProfile(database, {
      userId: access.userId,
      organizationId: access.organizationId
    });
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.onboarding_read_failed', 'provider', error);
    profileResult = { status: 'unavailable' };
  }

  if (profileResult.status === 'forbidden') {
    await redirectLocalized('/account');
    throw new Error('Forbidden.');
  }

  const profile = profileResult.status === 'ok' ? profileResult.profile : null;
  const selected = new Set(profileResult.status === 'ok' ? profileResult.categorySlugs : []);
  const capabilities = profileResult.status === 'ok' ? profileResult.capabilities : [];
  let attributes: Record<string, string> = {};
  if (profile?.attributesJson) {
    try {
      const parsed = JSON.parse(profile.attributesJson) as Record<string, unknown>;
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === 'string') {
          attributes[key] = value;
        }
      }
    } catch {
      attributes = {};
    }
  }
  const attrFields = attributeFieldsForType(profile?.providerTypeSlug);
  const prev = previousOnboardingStep(step);
  const stepIndex = providerOnboardingSteps.indexOf(step);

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
      <ol className="ops-flow" aria-label={t('stepsLabel')}>
        {providerOnboardingSteps.map((entry, index) => (
          <li key={entry} className={index === stepIndex ? 'is-active' : undefined}>
            <span className="ops-flow-step">{index + 1}</span>
            <div>
              <strong>{t(`step_${entry}`)}</strong>
            </div>
          </li>
        ))}
      </ol>

      <form action={saveOnboardingStepAction} className="provider-profile-form">
        <input type="hidden" name="step" value={step} />

        {step === 'identity' || step === 'type' ? (
          <>
            <label>
              <span>{t('businessType')}</span>
              <select name="providerTypeSlug" defaultValue={profile?.providerTypeSlug ?? ''} required={step === 'type'}>
                <option value="">{t('businessTypePlaceholder')}</option>
                {providerTypeCatalog.map((entry) => (
                  <option key={entry.slug} value={entry.slug}>{entry.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('legalName')}</span>
              <input name="legalName" maxLength={160} defaultValue={profile?.legalName ?? ''} />
            </label>
            <label>
              <span>{t('website')}</span>
              <input name="websiteUrl" type="url" maxLength={300} defaultValue={profile?.websiteUrl ?? ''} />
            </label>
            <div className="brief-overview">
              <label>
                <span>{t('hqCountry')}</span>
                <input name="hqCountry" maxLength={80} defaultValue={profile?.hqCountry ?? ''} />
              </label>
              <label>
                <span>{t('hqCity')}</span>
                <input name="hqCity" maxLength={120} defaultValue={profile?.hqCity ?? ''} />
              </label>
            </div>
            <div className="brief-overview">
              <label>
                <span>{t('yearEstablished')}</span>
                <input name="yearEstablished" type="number" min={1800} defaultValue={profile?.yearEstablished ?? ''} />
              </label>
              <label>
                <span>{t('employeeBand')}</span>
                <select name="employeeBand" defaultValue={profile?.employeeBand ?? ''}>
                  <option value="">{t('employeeBandPlaceholder')}</option>
                  {employeeBands.map((band) => (
                    <option key={band} value={band}>{band}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              <span>{t('summary')}</span>
              <textarea name="summary" rows={5} maxLength={800} defaultValue={profile?.summary ?? ''} />
            </label>
          </>
        ) : null}

        {step === 'services' ? (
          <>
            <label>
              <span>{t('serviceArea')}</span>
              <input name="serviceArea" required minLength={2} maxLength={160} defaultValue={profile?.serviceArea ?? ''} />
            </label>
            <fieldset className="field">
              <legend>{t('categories')}</legend>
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
            <label>
              <span>{t('capabilities')}</span>
              <textarea name="capabilities" rows={3} defaultValue={capabilities.join(', ')} />
            </label>
          </>
        ) : null}

        {step === 'capabilities' ? (
          <>
            <p className="notice">{t('typeFieldsHint')}</p>
            {attrFields.map((field) => (
              <label key={field.key}>
                <span>{field.label}</span>
                <input
                  name={`attr_${field.key}`}
                  maxLength={300}
                  placeholder={field.hint}
                  defaultValue={attributes[field.key] ?? ''}
                />
              </label>
            ))}
            <label>
              <span>{t('capabilities')}</span>
              <textarea name="capabilities" rows={3} defaultValue={capabilities.join(', ')} />
            </label>
          </>
        ) : null}

        {step === 'portfolio' ? (
          <p className="notice">
            {t('portfolioHint')}{' '}
            <Link href="/provider/portfolio" className="text-link">{t('openPortfolio')}</Link>
          </p>
        ) : null}

        {step === 'documents' ? (
          <p className="notice">
            {t('documentsHint')}{' '}
            <Link href="/provider/documents" className="text-link">{t('openDocuments')}</Link>
          </p>
        ) : null}

        {step === 'ai_review' ? (
          <p className="notice">{t('aiReviewHint')}</p>
        ) : null}

        {step === 'preview' ? (
          <>
            <ul className="summary-list">
              <li><strong>{t('completeness')}:</strong> {profile?.profileCompleteness ?? 0}%</li>
              <li><strong>{t('type')}:</strong> {profile?.providerTypeSlug ?? t('none')}</li>
              <li><strong>{t('serviceArea')}:</strong> {profile?.serviceArea || t('none')}</li>
              <li>
                <strong>{t('categories')}:</strong>{' '}
                {(profileResult.status === 'ok' ? profileResult.categories : []).length > 0
                  ? (profileResult.status === 'ok' ? profileResult.categories : [])
                      .map((slug) => categoryLabel(tLabels, slug))
                      .join(' · ')
                  : t('none')}
              </li>
            </ul>
            <p className="notice">{t('previewHint')}</p>
            <Link className="button primary" href="/provider">{t('openEditor')}</Link>
          </>
        ) : null}

        {step !== 'preview' ? (
          <div className="dash-action-buttons">
            <button className="ghost" type="submit" name="advance" value="0">{t('save')}</button>
            <button className="primary" type="submit" name="advance" value="1">{t('saveContinue')}</button>
          </div>
        ) : null}
      </form>

      <div className="dash-action-buttons mt-6">
        {prev ? <Link href={`/provider/onboarding?step=${prev}`} className="button ghost">{t('back')}</Link> : null}
        <Link href="/provider/overview" className="button ghost">{t('overview')}</Link>
      </div>
    </DashboardShell>
  );
}
