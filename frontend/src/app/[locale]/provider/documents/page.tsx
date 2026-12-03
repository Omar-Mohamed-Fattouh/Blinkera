import { getTranslations, setRequestLocale } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { roleAllows } from '@blinkera/domain/authorization';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  documentKinds,
  listProviderVerificationDocuments
} from '@blinkera/database/provider-documents';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { submitVerificationDocumentAction } from '@/lib/server/provider-workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderDocumentsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProviderDocuments');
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

  let result: Awaited<ReturnType<typeof listProviderVerificationDocuments>> | { status: 'unavailable' };
  try {
    result = await listProviderVerificationDocuments(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId, organizationId: access.organizationId }
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.documents_list_failed', 'provider', error);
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
      <p className="notice">{t('honesty')}</p>
      {result.rows.length === 0 ? <p className="notice">{t('empty')}</p> : (
        <ul className="summary-list">
          {result.rows.map((doc) => (
            <li key={doc.id}>
              <strong>{doc.title}</strong>
              <span className="muted"> · {doc.documentKind} · {doc.status}</span>
              {doc.storageRef ? <div className="muted">{doc.storageRef}</div> : null}
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form action={submitVerificationDocumentAction} className="ops-req-form">
          <h2>{t('submitHeading')}</h2>
          <label>
            <span>{t('kind')}</span>
            <select name="documentKind" required defaultValue="business_registration">
              {documentKinds.map((kind) => (
                <option key={kind} value={kind}>{kind}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{t('docTitle')}</span>
            <input name="title" required minLength={3} maxLength={160} />
          </label>
          <label>
            <span>{t('storageRef')}</span>
            <input name="storageRef" maxLength={500} placeholder={t('storageRefHint')} />
          </label>
          <label>
            <span>{t('notes')}</span>
            <textarea name="notes" rows={3} maxLength={500} />
          </label>
          <button className="primary" type="submit">{t('submit')}</button>
        </form>
      ) : null}

      <div className="dash-action-buttons mt-6">
        <Link href="/provider/onboarding?step=documents" className="button ghost">{t('backOnboarding')}</Link>
      </div>
    </DashboardShell>
  );
}
