import { pageMetadata } from '@/lib/seo';
import {
  CheckBadgeIcon,
  ClockIcon,
  DocumentCheckIcon,
  ShieldCheckIcon,
  XCircleIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listVerificationDocumentsForOps } from '@blinkera/database/provider-documents';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  ExecutiveKpiCard,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { humanizeCode } from '@/lib/format-human';
import { reviewProviderDocumentAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';
import { ToastMessage } from '@/components/ToastMessage';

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
      { userId: identity.userId, limit: null }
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

  const pendingCount = rows.filter((r) => r.status === 'pending' || r.status === 'submitted').length;
  const acceptedCount = rows.filter((r) => r.status === 'accepted' || r.status === 'verified').length;
  const rejectedCount = rows.filter((r) => r.status === 'rejected').length;

  return (
    <DashboardShell
      area="ops"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <div className="mb-4 flex justify-end">
        <Link
          href="/admin/providers"
          className="inline-flex items-center rounded border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0f5c4c] no-underline"
        >
          {locale === 'ar' ? 'إدارة الموردين' : 'Provider management'}
        </Link>
      </div>

      <ExecutiveHero
        eyebrow="Trust & Compliance"
        title={t('title')}
        subtitle={t('lede')}
        actions={
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
          >
            {t('backAdmin')}
          </Link>
        }
      />

      {unavailable ? (
        <ToastMessage kind="error">
          {t('unavailable')}
        </ToastMessage>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <ExecutiveKpiCard
          label="Pending Review"
          value={pendingCount}
          icon={<ClockIcon className="h-4.5 w-4.5" />}
          tone={pendingCount > 0 ? 'amber' : 'slate'}
        />
        <ExecutiveKpiCard
          label="Verified"
          value={acceptedCount}
          icon={<CheckBadgeIcon className="h-4.5 w-4.5" />}
          tone="emerald"
        />
        <ExecutiveKpiCard
          label="Rejected"
          value={rejectedCount}
          icon={<XCircleIcon className="h-4.5 w-4.5" />}
          tone={rejectedCount > 0 ? 'rose' : 'slate'}
        />
      </div>

      <ExecutiveCard
        title={t('title')}
        subtitle={t('honesty')}
        badge={rows.length}
        icon={<ShieldCheckIcon className="h-5 w-5" />}
        flush
      >
        {!unavailable && rows.length === 0 ? (
          <ExecutiveEmpty
            icon={<DocumentCheckIcon className="h-5 w-5" />}
            title={t('empty')}
            description={t('honesty')}
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map((row) => (
              <div key={row.id} className="p-5 hover:bg-slate-50/50 transition">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="m-0 text-[15px] font-bold text-slate-900">{row.title}</h3>
                      <StatusPill label={humanizeCode(row.status)} />
                    </div>
                    <p className="mt-1 mb-0 text-xs text-slate-500">
                      {t('provider')}: <strong className="text-slate-700">{row.providerName}</strong> · {t('kind')}: {humanizeCode(row.documentKind)}
                    </p>
                    {row.storageRef ? (
                      <p className="mt-1 mb-0 text-[11.5px] font-mono text-slate-400">
                        {row.storageRef}
                      </p>
                    ) : null}
                    {row.notes ? (
                      <p className="mt-2 mb-0 text-sm text-slate-700 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70">
                        {row.notes}
                      </p>
                    ) : null}
                  </div>
                </div>

                <form action={reviewProviderDocumentAction} className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <input type="hidden" name="documentId" value={row.id} />
                  <div className="field !m-0 flex-1">
                    <label className="text-xs font-semibold text-slate-600">{t('notes')}</label>
                    <input
                      name="reviewNotes"
                      type="text"
                      maxLength={500}
                      placeholder="Optional compliance review note..."
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      className="primary"
                      type="submit"
                      name="decision"
                      value="accepted"
                    >
                      {t('accept')}
                    </button>
                    <button
                      className="ghost !text-rose-700 hover:!border-rose-300 hover:!bg-rose-50"
                      type="submit"
                      name="decision"
                      value="rejected"
                    >
                      {t('reject')}
                    </button>
                  </div>
                </form>
              </div>
            ))}
          </div>
        )}
      </ExecutiveCard>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/admin/verification');
