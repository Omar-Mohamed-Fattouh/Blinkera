import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getDisputeDetail } from '@blinkera/database/disputes';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { transitionDisputeAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { requirePlatformSupportWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

export default async function DisputeDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; disputeId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, disputeId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await requirePlatformSupportWorkspace(`/disputes/${disputeId}`);
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const detail = await getDisputeDetail(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: identity.userId, disputeId }
  );
  if (detail.status !== 'ok') {
    throw new Error('Dispute unavailable');
  }

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={`${t('disputeDetail')}: ${detail.dispute.category}`}
      lede={t('disputeLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p><strong>{t('status')}:</strong> {detail.dispute.status}</p>
      <p>{detail.dispute.description}</p>
      {detail.dispute.requestedResolution ? (
        <p className="muted">{t('requestedResolution')}: {detail.dispute.requestedResolution}</p>
      ) : null}
      {detail.dispute.conversationId ? (
        <p><Link href={`/messages/${detail.dispute.conversationId}`} className="text-link">{t('openConversation')}</Link></p>
      ) : null}
      {detail.dispute.supportTicketId ? (
        <p><Link href={`/support/${detail.dispute.supportTicketId}`} className="text-link">{t('openTicket')}</Link></p>
      ) : null}
      {detail.canDecide ? (
        <form action={transitionDisputeAction} className="journey-form dash-panel mt-6">
          <input type="hidden" name="disputeId" value={detail.dispute.id} />
          <div className="field">
            <label htmlFor="newStatus">{t('status')}</label>
            <select id="newStatus" name="newStatus" defaultValue="UNDER_REVIEW">
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="EVIDENCE_REQUESTED">EVIDENCE_REQUESTED</option>
              <option value="MEDIATION">MEDIATION</option>
              <option value="DECISION_PENDING">DECISION_PENDING</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="resolution">{t('resolution')}</label>
            <textarea id="resolution" name="resolution" rows={3} />
          </div>
          <div className="field">
            <label htmlFor="financialImpactAmount">{t('financialImpact')}</label>
            <input id="financialImpactAmount" name="financialImpactAmount" placeholder="0.00" />
          </div>
          <button type="submit" className="primary">{t('updateDispute')}</button>
        </form>
      ) : null}
    </DashboardShell>
  );
}
