import { pageMetadata } from '@/lib/seo';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  LockClosedIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { z } from 'zod';
import { parseDatabaseEnvironment, readStripeEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  projectHasVerifiedBuyerServiceFee,
  quoteBuyerServiceFeeForProject,
  reconcileBuyerServiceFeeFromStripe
} from '@blinkera/database/platform-billing';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { BuyerServiceFeePayment } from '@/components/project-workspace/BuyerServiceFeePayment';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { ToastMessage } from '@/components/ToastMessage';
import { userMessage } from '@/lib/user-message';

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
        <ToastMessage kind="error">{quote.reason}</ToastMessage>
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {userMessage(quote.reason, locale, 'error')}
        </p>
        <Link href={`/projects/${projectId}`}>{t('backToProject')}</Link>
      </DashboardShell>
    );
  }

  await reconcileBuyerServiceFeeFromStripe(db, projectId);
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
      pageHead={false}
    >
      <div className="mx-auto w-full max-w-[1040px] py-2">
        <div className="mb-6">
          <Link
            href={`/projects/${projectId}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 no-underline transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
            <span>{t('backToProject')}</span>
          </Link>

          <h1 className="m-0 mt-4 text-2xl font-semibold tracking-tight text-slate-900">
            {t('payTitle')}
          </h1>
          <p className="m-0 mt-1 max-w-[60ch] text-sm text-slate-500">
            {t('payLede')}
          </p>
        </div>

        <FormMessage error={query.error} notice={query.notice} />

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Left: Embedded Payment Card */}
          <div className="min-w-0">
            {verified.paid ? (
              <section
                className="rounded-2xl border border-[#cfe7d8] bg-[#f7fbf9] p-6"
                role="status"
              >
                <div className="flex items-start gap-3">
                  <CheckCircleIcon className="mt-0.5 h-6 w-6 shrink-0 text-[#154d2e]" aria-hidden />
                  <div className="min-w-0 space-y-2">
                    <h2 className="m-0 text-base font-semibold text-[#154d2e]">
                      {t('payAlreadyPaidTitle')}
                    </h2>
                    <p className="m-0 text-sm leading-relaxed text-slate-600">
                      {t('payAlreadyPaidBody')}
                    </p>
                    <div className="pt-2">
                      <Link
                        className="inline-flex items-center justify-center rounded-xl bg-[#18442e] px-5 py-2.5 text-sm font-semibold text-white no-underline transition hover:bg-[#123523]"
                        href={`/projects/${projectId}?tab=review`}
                      >
                        {t('approveAnalysis')}
                      </Link>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_2px_16px_rgba(15,23,42,0.04)]">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="m-0 text-base font-semibold text-slate-900">
                      {t('payEmbeddedHeading')}
                    </h2>
                    <p className="m-0 mt-0.5 text-xs text-slate-500">
                      {t('payEmbeddedCopy')}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                    <LockClosedIcon className="h-3 w-3" aria-hidden />
                    <span>Stripe</span>
                  </span>
                </div>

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

          {/* Right: Crisp Receipt Summary */}
          <aside className="rounded-2xl border border-slate-200/80 bg-white p-6 lg:sticky lg:top-6">
            <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t('paySummaryHeading')}
            </h2>

            <p className="m-0 mt-2 text-sm font-semibold text-slate-900" dir="auto">
              {quote.project.name}
            </p>

            <dl className="m-0 mt-5 divide-y divide-slate-100 border-y border-slate-100 text-sm">
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-xs text-slate-500">{t('payProjectBudget')}</dt>
                <dd className="m-0 text-end font-medium text-slate-800">
                  {quote.project.budgetText}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-xs text-slate-500">{t('payFeeRate')}</dt>
                <dd className="m-0 text-end font-medium text-slate-800">
                  {quote.rule.percentageRate
                    ? `${quote.rule.percentageRate}%`
                    : quote.rule.method}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-xs text-slate-500">{t('payServiceFee')}</dt>
                <dd className="m-0 text-end font-medium text-slate-800">
                  {quote.quote.amount} {quote.quote.currency}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-xs text-slate-500">{t('payTax')}</dt>
                <dd className="m-0 text-end font-medium text-slate-800">
                  {quote.taxTotal} {quote.quote.currency}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex items-baseline justify-between gap-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t('payTotalDue')}
              </span>
              <span className="text-2xl font-semibold tracking-tight text-[#154d2e]">
                {quote.totalDue}{' '}
                <span className="text-sm font-medium text-slate-500">{quote.quote.currency}</span>
              </span>
            </div>

            <div className="mt-5 flex items-start gap-2.5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500" role="note">
              <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#18442e]" aria-hidden />
              <div className="space-y-1">
                <p className="m-0">{t('payDisclaimer')}</p>
                <p className="m-0 text-[11px] text-slate-400">
                  {t('payCurrencyNote', { currency: quote.quote.currency })}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/projects/[projectId]/pay');
