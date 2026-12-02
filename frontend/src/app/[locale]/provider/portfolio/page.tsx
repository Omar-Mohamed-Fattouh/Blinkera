import { getTranslations, setRequestLocale } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { roleAllows } from '@blinkera/domain/authorization';
import { categoryCatalog } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProviderPortfolio } from '@blinkera/database/provider-portfolio';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';
import {
  createPortfolioItemAction,
  deletePortfolioItemAction
} from '@/lib/server/provider-workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderPortfolioPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProviderPortfolio');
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

  let result: Awaited<ReturnType<typeof listProviderPortfolio>> | { status: 'unavailable' };
  try {
    result = await listProviderPortfolio(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId, organizationId: access.organizationId }
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.portfolio_list_failed', 'provider', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'forbidden') {
    await redirectLocalized('/account');
    throw new Error('Forbidden.');
  }
  if (result.status !== 'ok') {
    return (
      <DashboardShell
        area="provider"
        title={t('title')}
        lede={t('unavailable')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="error">{t('unavailable')}</p>
      </DashboardShell>
    );
  }

  const canManage = roleAllows(result.role, 'provider:manage');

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
      {result.rows.length === 0 ? <p className="notice">{t('empty')}</p> : (
        <ul className="summary-list">
          {result.rows.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <span className="muted"> · {item.published ? t('published') : t('draft')}</span>
              <div>{item.summary}</div>
              {canManage ? (
                <form action={deletePortfolioItemAction} className="mt-4">
                  <input type="hidden" name="itemId" value={item.id} />
                  <button className="ghost" type="submit">{t('remove')}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form action={createPortfolioItemAction} className="ops-req-form">
          <h2>{t('addHeading')}</h2>
          <label>
            <span>{t('itemTitle')}</span>
            <input name="title" required minLength={3} maxLength={160} />
          </label>
          <label>
            <span>{t('summary')}</span>
            <textarea name="summary" rows={3} maxLength={1000} />
          </label>
          <label>
            <span>{t('industry')}</span>
            <input name="industry" maxLength={120} />
          </label>
          <label>
            <span>{t('category')}</span>
            <select name="categorySlug" defaultValue="">
              <option value="">{t('categoryNone')}</option>
              {categoryCatalog.map((category) => (
                <option key={category.slug} value={category.slug}>{category.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{t('role')}</span>
            <input name="role" maxLength={160} />
          </label>
          <label>
            <span>{t('url')}</span>
            <input name="externalUrl" type="url" maxLength={500} />
          </label>
          <label>
            <input type="checkbox" name="published" value="1" /> {t('publishPublic')}
          </label>
          <button className="primary" type="submit">{t('save')}</button>
        </form>
      ) : null}

      <div className="dash-action-buttons mt-6">
        <Link href="/provider/onboarding?step=portfolio" className="button ghost">{t('backOnboarding')}</Link>
      </div>
    </DashboardShell>
  );
}
