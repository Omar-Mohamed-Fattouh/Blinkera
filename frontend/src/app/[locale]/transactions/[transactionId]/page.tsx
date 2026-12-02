import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getCommerceTransactionDetail } from '@blinkera/database/commerce-transactions';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  createSandboxPaymentAction,
  transitionMilestoneAction,
  transitionTransactionAction
} from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function TransactionDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; transactionId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, transactionId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const detail = await getCommerceTransactionDetail(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    {
      userId: access.userId,
      transactionId,
      organizationId: active.status === 'ready' ? active.organizationId : null
    }
  );
  if (detail.status !== 'ok') {
    await redirectLocalized('/account/finance');
    throw new Error('Transaction unavailable');
  }

  return (
    <DashboardShell
      area="hub"
      title={`${t('transactionsTitle')} · ${detail.transaction.status}`}
      lede={t('transactionsLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p>
        {detail.transaction.agreedAmount} {detail.transaction.currency}
      </p>
      {detail.transaction.conversationId ? (
        <p>
          <Link href={`/messages/${detail.transaction.conversationId}`} className="text-link">
            Open transaction conversation
          </Link>
        </p>
      ) : null}

      <section className="mt-6">
        <h2>Milestones</h2>
        <ul className="stack-list">
          {detail.milestones.map((milestone) => (
            <li key={milestone.id}>
              {milestone.title} — {milestone.amount} · {milestone.status}
              <form action={transitionMilestoneAction} className="inline-form mt-2">
                <input type="hidden" name="transactionId" value={transactionId} />
                <input type="hidden" name="milestoneId" value={milestone.id} />
                <select name="newStatus" defaultValue="submitted">
                  <option value="submitted">submitted</option>
                  <option value="approved">approved</option>
                  <option value="rejected">rejected</option>
                  <option value="paid">paid</option>
                </select>
                <button type="submit" className="button ghost">Update</button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2>Events</h2>
        <ul className="stack-list">
          {detail.events.map((event) => (
            <li key={event.id}>{event.previousStatus ?? '∅'} → {event.newStatus}</li>
          ))}
        </ul>
      </section>

      <div className="dash-action-buttons mt-6">
        <Link
          className="button ghost"
          href={`/support/new?commerceTransactionId=${transactionId}&agreementId=${detail.transaction.agreementId}`}
        >
          {t('newTicket')}
        </Link>
        <form action={transitionTransactionAction}>
          <input type="hidden" name="transactionId" value={transactionId} />
          <select name="newStatus" defaultValue="ACTIVE">
            <option value="AWAITING_INITIAL_PAYMENT">AWAITING_INITIAL_PAYMENT</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="ON_HOLD">ON_HOLD</option>
            <option value="DISPUTED">DISPUTED</option>
          </select>
          <button type="submit" className="button ghost">Update status</button>
        </form>
        <form action={createSandboxPaymentAction}>
          <input type="hidden" name="transactionId" value={transactionId} />
          <input type="hidden" name="amount" value={detail.transaction.agreedAmount} />
          <input type="hidden" name="currency" value={detail.transaction.currency} />
          <input type="hidden" name="method" value="sandbox_card" />
          <button type="submit" className="primary">Confirm sandbox payment</button>
        </form>
      </div>
      <p className="muted mt-4">{t('honestyPayments')}</p>
    </DashboardShell>
  );
}
