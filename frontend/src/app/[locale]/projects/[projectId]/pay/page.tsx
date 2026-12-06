import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { z } from 'zod';
import { parseDatabaseEnvironment, readStripeEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  projectHasVerifiedBuyerServiceFee,
  quoteBuyerServiceFeeForProject
} from '@blinkera/database/platform-billing';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { BuyerServiceFeePayment } from '@/components/project-workspace/BuyerServiceFeePayment';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';

export const dynamic = 'force-dynamic';

export default async function ProjectServiceFeePayPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; projectId: string }>;
  searchParams: Promise<{ error?: string; notice?: string; payment_intent?: string; redirect_status?: string }>;
}) {
  const { locale, projectId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Projects');
  const query = await searchParams;

  if (!z.uuid().safeParse(projectId).success) {
    notFound();
  }

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('payTitle')} status={access.status} area="customer" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const quote = await quoteBuyerServiceFeeForProject(db, {
    userId: access.userId,
    organizationId: access.organizationId,
    projectId
  });

  if (quote.status === 'forbidden') {
    await redirectLocalized('/projects?error=' + encodeURIComponent('Forbidden'));
    throw new Error('Forbidden');
  }
  if (quote.status === 'not_found') {
    notFound();
  }
  if (quote.status === 'invalid') {
    return (
      <DashboardShell
        area="customer"
        title={t('payTitle')}
        lede={t('payLede')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
        hero={false}
        pageHead
      >
        <p className="notice is-error" role="alert">{quote.reason}</p>
        <Link href={`/projects/${projectId}`}>{t('backToProject')}</Link>
      </DashboardShell>
    );
  }

  const verified = await projectHasVerifiedBuyerServiceFee(db, projectId);
  const appUrl = (readStripeEnvironment().BLINKERA_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const returnUrl = `${appUrl}/${locale}/projects/${projectId}/pay`;

  return (
    <DashboardShell
      area="customer"
      title={t('payTitle')}
      lede={t('payLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead
    >
      <div className="pw pw-pay">
        <FormMessage error={query.error} notice={query.notice} />

        <section className="pw-block pw-pay-summary">
          <div className="pw-block-head">
            <h2>{t('paySummaryHeading')}</h2>
            <Link href={`/projects/${projectId}`}>{t('backToProject')}</Link>
          </div>

          <dl className="pw-field-list">
            <div className="pw-field-row">
              <dt>{t('payProjectTitle')}</dt>
              <dd>{quote.project.name}</dd>
            </div>
            <div className="pw-field-row">
              <dt>{t('payProjectBudget')}</dt>
              <dd>
                {quote.project.budgetText}
                <span className="pw-muted"> ({quote.project.budgetAmount})</span>
              </dd>
            </div>
            <div className="pw-field-row">
              <dt>{t('payFeeRate')}</dt>
              <dd>
                {quote.rule.percentageRate
                  ? `${quote.rule.percentageRate}%`
                  : quote.rule.method}
              </dd>
            </div>
            <div className="pw-field-row">
              <dt>{t('payServiceFee')}</dt>
              <dd>
                <strong>
                  {quote.quote.amount} {quote.quote.currency}
                </strong>
              </dd>
            </div>
            <div className="pw-field-row">
              <dt>{t('payTax')}</dt>
              <dd>
                {quote.taxTotal} {quote.quote.currency}
              </dd>
            </div>
            <div className="pw-field-row">
              <dt>{t('payTotalDue')}</dt>
              <dd>
                <strong>
                  {quote.totalDue} {quote.quote.currency}
                </strong>
              </dd>
            </div>
          </dl>

          <p className="notice" role="note">
            {t('payDisclaimer')}
          </p>
          <p className="pw-muted">{t('payCurrencyNote', { currency: quote.quote.currency })}</p>
        </section>

        {verified.paid ? (
          <section className="pw-block pw-pay-success" role="status">
            <h2>{t('payAlreadyPaidTitle')}</h2>
            <p className="pw-muted">{t('payAlreadyPaidBody')}</p>
            <Link className="primary" href={`/projects/${projectId}?tab=review`}>
              {t('approveAnalysis')}
            </Link>
          </section>
        ) : (
          <section className="pw-block">
            <h2>{t('payEmbeddedHeading')}</h2>
            <p className="pw-muted">{t('payEmbeddedCopy')}</p>
            <BuyerServiceFeePayment
              projectId={projectId}
              returnUrl={returnUrl}
              submitOpsHref={`/${locale}/projects/${projectId}?tab=review`}
              labels={{
                confirmLabel: t('payConfirmLabel'),
                confirmHint: t('payConfirmHint'),
                startPay: t('payStart'),
                payNow: t('payNow'),
                processing: t('payProcessing'),
                successTitle: t('paySuccessTitle'),
                successBody: t('paySuccessBody'),
                submitOps: t('approveAnalysis'),
                failureTitle: t('payFailureTitle'),
                retry: t('payRetry'),
                backToProject: t('backToProject'),
                stripeUnavailable: t('payStripeUnavailable')
              }}
            />
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
