import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listTicketCategories } from '@blinkera/database/support-tickets';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { createSupportTicketAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function NewSupportTicketPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    error?: string;
    notice?: string;
    projectId?: string;
    opportunityId?: string;
    proposalId?: string;
    agreementId?: string;
    commerceTransactionId?: string;
  }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const categories = await listTicketCategories(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL)
  );

  return (
    <DashboardShell
      area="hub"
      title={t('newTicket')}
      lede={t('supportLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <form action={createSupportTicketAction} className="journey-form dash-panel">
        <input type="hidden" name="projectId" value={query.projectId ?? ''} />
        <input type="hidden" name="opportunityId" value={query.opportunityId ?? ''} />
        <input type="hidden" name="proposalId" value={query.proposalId ?? ''} />
        <input type="hidden" name="agreementId" value={query.agreementId ?? ''} />
        <input type="hidden" name="commerceTransactionId" value={query.commerceTransactionId ?? ''} />
        <div className="field">
          <label htmlFor="title">{t('ticketTitle')}</label>
          <input
            id="title"
            name="title"
            required
            maxLength={200}
            placeholder={t('ticketTitlePlaceholder')}
          />
        </div>
        <div className="field">
          <label htmlFor="categorySlug">{t('category')}</label>
          <select id="categorySlug" name="categorySlug" required defaultValue="general_inquiry">
            {categories.map((category) => {
              const key = `ticketCategory.${category.slug}`;
              const label = t.has(key) ? t(key) : category.label;
              return (
                <option key={category.slug} value={category.slug}>{label}</option>
              );
            })}
          </select>
        </div>
        <div className="field">
          <label htmlFor="priority">{t('priority')}</label>
          <select id="priority" name="priority" defaultValue="NORMAL">
            <option value="LOW">{t('priorityLow')}</option>
            <option value="NORMAL">{t('priorityNormal')}</option>
            <option value="HIGH">{t('priorityHigh')}</option>
            <option value="URGENT">{t('priorityUrgent')}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="description">{t('description')}</label>
          <textarea
            id="description"
            name="description"
            required
            maxLength={4000}
            rows={6}
            placeholder={t('ticketDescriptionPlaceholder')}
          />
        </div>
        <button type="submit" className="primary">{t('submitTicket')}</button>
      </form>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/support/new');
