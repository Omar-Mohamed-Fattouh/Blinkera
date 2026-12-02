import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listVerificationDocumentsForOps } from '@blinkera/database/provider-documents';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { reviewProviderDocumentAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminVerificationPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('AdminVerification');
  const query = await searchParams;
  await requirePlatformWorkspace('/admin/verification');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let unavailable = false;
  type VerificationRow = {
    id: string;
    organizationId: string;
    providerName: string;
    providerSlug: string;
    documentKind: string;
    title: string;
    storageRef: string;
    notes: string;
    status: string;
    createdAt: Date;
  };
  let rows: VerificationRow[] = [];

  try {
    const result = await listVerificationDocumentsForOps(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: identity.userId, limit: 50 }
    );
    if (result.status === 'ok') {
      rows = result.rows;
    } else {
      unavailable = true;
    }
  } catch (error) {
    logServerError('admin.verification_list_failed', 'admin', error);
    unavailable = true;
  }

  return (
    <DashboardShell
      area="ops"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{t('honesty')}</p>
      {unavailable ? <p className="error" role="alert">{t('unavailable')}</p> : null}
      {!unavailable && rows.length === 0 ? <p className="notice">{t('empty')}</p> : null}
      <ul className="ops-card-list">
        {rows.map((row) => (
          <li key={row.id} className="ops-work-card">
            <h3>{row.title}</h3>
            <p className="muted">
              {t('provider')}: {row.providerName} ({row.providerSlug}) · {t('kind')}: {row.documentKind} · {t('status')}: {row.status}
            </p>
            {row.storageRef ? <p className="muted">{row.storageRef}</p> : null}
            {row.notes ? <p>{row.notes}</p> : null}
            <form action={reviewProviderDocumentAction} className="ops-req-form">
              <input type="hidden" name="documentId" value={row.id} />
              <label>
                <span>{t('notes')}</span>
                <textarea name="reviewNotes" rows={2} maxLength={500} />
              </label>
              <div className="dash-action-buttons">
                <button className="primary" type="submit" name="decision" value="accepted">{t('accept')}</button>
                <button className="ghost" type="submit" name="decision" value="rejected">{t('reject')}</button>
              </div>
            </form>
          </li>
        ))}
      </ul>
      <div className="dash-action-buttons mt-6">
        <Link href="/admin" className="button ghost">{t('backAdmin')}</Link>
      </div>
    </DashboardShell>
  );
}
