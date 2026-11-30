import { getTranslations, setRequestLocale } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { roleAllows } from '@blinkera/domain/authorization';
import { categoryCatalog } from '@blinkera/domain/categories';
import { isProviderProfileStatus, nextProviderProfileStatuses, type ProviderProfileStatus } from '@blinkera/domain/providers';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProviderProfile } from '@blinkera/database/providers';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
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
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} />;
  }

  let result: ProviderResult;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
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
      <AuthShell area="provider" title={t('title')} lede={t('loadFailed')}>
        <p className="error" role="alert">{t('connectionHint')}</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="provider" title={t('title')} lede={t('forbidden')}>
        <p><Link href="/account">{t('openAccount')}</Link></p>
      </AuthShell>
    );
  }

  const profile = result.status === 'ok' ? result.profile : null;
  const currentStatus: ProviderProfileStatus | null = profile && isProviderProfileStatus(profile.status)
    ? profile.status
    : null;
  const canManage = roleAllows(result.role, 'provider:manage');
  const selected = new Set(result.status === 'ok' ? result.categorySlugs : []);
  const categories = result.status === 'ok' ? result.categories : [];
  const capabilities = result.status === 'ok' ? result.capabilities : [];
  const transitions = currentStatus ? nextProviderProfileStatuses(currentStatus) : [];

  return (
    <AuthShell area="provider" title={t('title')} lede={t('lede')}>
      <FormMessage error={query.error} notice={query.notice} />
      <p><strong>{t('directoryStatus')}:</strong> {currentStatus ?? t('notSaved')}</p>
      {profile ? (
        <ul className="summary-list">
          <li><strong>{t('serviceArea')}:</strong> {profile.serviceArea}</li>
          <li><strong>{t('categories')}:</strong> {categories.join(', ') || t('none')}</li>
          <li><strong>{t('capabilities')}:</strong> {capabilities.join(', ') || t('none')}</li>
        </ul>
      ) : (
        <p className="notice">{t('noProfile')}</p>
      )}

      {canManage && transitions.length > 0 ? (
        <div className="actions">
          {transitions.map((status) => (
            <form key={status} action={transitionProviderProfileAction}>
              <input type="hidden" name="status" value={status} />
              <button className="ghost" type="submit">
                {status === 'listed' ? t('listDirectory') : t('unlistDirectory')}
              </button>
            </form>
          ))}
        </div>
      ) : null}

      {canManage ? (
        <form action={saveProviderProfileAction}>
          <div className="field">
            <label htmlFor="provider-summary">{t('summary')}</label>
            <textarea id="provider-summary" name="summary" required minLength={20} maxLength={800} rows={5} defaultValue={profile?.summary ?? ''} />
          </div>
          <div className="field">
            <label htmlFor="provider-area">{t('serviceArea')}</label>
            <input id="provider-area" name="serviceArea" required minLength={2} maxLength={160} defaultValue={profile?.serviceArea ?? ''} />
          </div>
          <fieldset className="field">
            <legend>{t('categories')}</legend>
            <div className="check-list">
              {categoryCatalog.map((category) => (
                <label key={category.slug}>
                  <input type="checkbox" name="categorySlugs" value={category.slug} defaultChecked={selected.has(category.slug)} />
                  {category.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="provider-capabilities">{t('capabilities')} <span className="muted">({t('capabilitiesHint')})</span></label>
            <input
              id="provider-capabilities"
              name="capabilities"
              maxLength={700}
              defaultValue={capabilities.join(', ')}
            />
          </div>
          <div className="actions">
            <button className="primary" type="submit">{t('saveDraft')}</button>
          </div>
        </form>
      ) : (
        <p className="notice">{t('membersHint')}</p>
      )}
    </AuthShell>
  );
}
