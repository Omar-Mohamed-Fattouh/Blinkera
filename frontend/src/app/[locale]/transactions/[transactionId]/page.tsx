import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment, sandboxPaymentConfirmEnabled } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { getCommerceTransactionDetail } from '@blinkera/database/commerce-transactions';
import { isPlatformFinanceRole, isPlatformOpsRole } from '@blinkera/domain/authorization';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  confirmSandboxPaymentAction,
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

  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(database, { userId: access.userId });
  const platform = memberships.find((org) => org.kind === 'platform');
  const canManageCommerce = Boolean(
    platform && (isPlatformOpsRole(platform.role) || isPlatformFinanceRole(platform.role))
  );
  const confirmEnabled = sandboxPaymentConfirmEnabled();

  const detail = await getCommerceTransactionDetail(database, {
    userId: access.userId,
    transactionId,
    organizationId: active.status === 'ready' ? active.organizationId : null
  });
  if (detail.status !== 'ok') {
    await redirectLocalized('/account/finance');
    throw new Error('Transaction unavailable');
  }

  const pendingPayments = detail.payments.filter(
    (payment) => payment.status === 'PENDING' || payment.status === 'CREATED'
  );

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
            {t('openConversation')}
          </Link>
        </p>
      ) : null}

      <section className="mt-6">
        <h2>{t('milestonesTitle')}</h2>
        <ul className="stack-list">
          {detail.milestones.map((milestone) => (
            <li key={milestone.id}>
              {milestone.title} — {milestone.amount} · {milestone.status}
              {canManageCommerce ? (
                <form action={transitionMilestoneAction} className="inline-form mt-2">
                  <input type="hidden" name="transactionId" value={transactionId} />
                  <input type="hidden" name="milestoneId" value={milestone.id} />
                  <select name="newStatus" defaultValue="submitted">
                    <option value="submitted">{t('milestoneSubmitted')}</option>
                    <option value="approved">{t('milestoneApproved')}</option>
                    <option value="rejected">{t('milestoneRejected')}</option>
                    <option value="paid">{t('milestonePaid')}</option>
                  </select>
                  <button type="submit" className="button ghost">{t('updateMilestone')}</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2>{t('eventsTitle')}</h2>
        <ul className="stack-list">
          {detail.events.map((event) => (
            <li key={event.id}>{event.previousStatus ?? '∅'} → {event.newStatus}</li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2>{t('paymentsTitle')}</h2>
        {detail.payments.length === 0 ? (
          <p className="muted">{t('emptyPayments')}</p>
        ) : (
          <ul className="stack-list">
            {detail.payments.map((payment) => (
              <li key={payment.id}>
                {payment.amount} {payment.currency} · {payment.status} · {payment.providerId}
                {canManageCommerce &&
                confirmEnabled &&
                (payment.status === 'PENDING' || payment.status === 'CREATED') ? (
                  <form action={confirmSandboxPaymentAction} className="inline-form mt-2">
                    <input type="hidden" name="transactionId" value={transactionId} />
                    <input type="hidden" name="paymentIntentId" value={payment.id} />
                    <button type="submit" className="button ghost">{t('confirmSandboxPayment')}</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {!confirmEnabled && pendingPayments.length > 0 ? (
          <p className="muted mt-2">{t('sandboxConfirmDisabledHint')}</p>
        ) : null}
      </section>

      <div className="dash-action-buttons mt-6">
        <Link
          className="button ghost"
          href={`/support/new?commerceTransactionId=${transactionId}&agreementId=${detail.transaction.agreementId}`}
        >
          {t('newTicket')}
        </Link>
        {canManageCommerce ? (
          <form action={transitionTransactionAction}>
            <input type="hidden" name="transactionId" value={transactionId} />
            <select name="newStatus" defaultValue="ACTIVE">
              <option value="AWAITING_INITIAL_PAYMENT">{t('txAwaitingInitialPayment')}</option>
              <option value="ACTIVE">{t('txActive')}</option>
              <option value="IN_PROGRESS">{t('txInProgress')}</option>
              <option value="COMPLETED">{t('txCompleted')}</option>
              <option value="ON_HOLD">{t('txOnHold')}</option>
              <option value="DISPUTED">{t('txDisputed')}</option>
              <option value="CANCEL_REQUESTED">{t('txCancelRequested')}</option>
              <option value="CANCELLED">{t('txCancelled')}</option>
            </select>
            <button type="submit" className="button ghost">{t('updateStatus')}</button>
          </form>
        ) : null}
        <form action={createSandboxPaymentAction}>
          <input type="hidden" name="transactionId" value={transactionId} />
          <input type="hidden" name="amount" value={detail.transaction.agreedAmount} />
          <input type="hidden" name="currency" value={detail.transaction.currency} />
          <input type="hidden" name="method" value="sandbox_card" />
          <button type="submit" className="primary">{t('createSandboxPayment')}</button>
        </form>
      </div>
      <p className="muted mt-4">{t('cancelMidFlightHint')}</p>
      <p className="muted mt-2">{t('honestyPayments')}</p>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/transactions/[transactionId]');
