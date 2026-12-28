import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCustomerAgreements } from '@blinkera/database/negotiations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  agreementStatusLabel,
  intermediaryDisclosureLabel
} from '@/lib/i18n/marketplace-labels';
import { submitProviderReviewAction } from '@/lib/server/agreement-actions';
import { acceptFeeTermsAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listCustomerAgreementsViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { ToastMessage } from '@/components/ToastMessage';

class NoCompanyYet extends Error {}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AgreementsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Agreements');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    id: string;
    title: string;
    status: string;
    versionNumber: number;
    providerPartyName: string;
    customerPartyName: string;
    intermediaryDisclosure: string;
    commercialTerms: string;
    scopeSummary: string;
    recordedAt: string | null;
    projectName: string;
  }> = [];

  try {
    if (access.status !== 'ready') {
      throw new NoCompanyYet();
    }
    const nest = await listCustomerAgreementsViaMarketplaceApi({ limit: 50 });
    if (nest.status === 'ok') {
      rows = nest.rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        versionNumber: row.versionNumber,
        providerPartyName: row.providerPartyName,
        customerPartyName: row.customerPartyName,
        intermediaryDisclosure: row.intermediaryDisclosure,
        commercialTerms: row.commercialTerms,
        scopeSummary: row.scopeSummary,
        recordedAt: row.recordedAt,
        projectName: row.projectName
      }));
    } else if (nest.status === 'forbidden') {
      forbidden = true;
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const result = await listCustomerAgreements(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      });
      if (result.status === 'forbidden') {
        forbidden = true;
      } else {
        rows = result.rows.map((row) => ({
          id: row.id,
          title: row.title,
          status: row.status,
          versionNumber: row.versionNumber,
          providerPartyName: row.providerPartyName,
          customerPartyName: row.customerPartyName,
          intermediaryDisclosure: row.intermediaryDisclosure,
          commercialTerms: row.commercialTerms,
          scopeSummary: row.scopeSummary,
          recordedAt: row.recordedAt ? row.recordedAt.toISOString() : null,
          projectName: row.projectName
        }));
      }
    }
  } catch (error) {
    if (error instanceof NoCompanyYet) {
      rows = [];
    } else {
      logServerError('agreements.list_failed', 'customer', error);
      unavailable = true;
    }
  }

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={forbidden ? t('forbidden') : t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="mb-4">
        <Link className="button ghost" href="/provider-deals">
          {locale === 'ar' ? 'العروض والصفقات' : 'Proposals and deals'}
        </Link>
      </p>
      {forbidden ? (
        <p><Link href="/account">{t('openAccount')}</Link></p>
      ) : (
        <>
          <p className="notice">{t('honesty')}</p>
          {unavailable ? <ToastMessage kind="error">{t('unavailable')}</ToastMessage> : null}
          {rows.length === 0 ? (
            <p className="notice">{t('empty')}</p>
          ) : (
            <ul className="summary-list">
              {rows.map((row) => (
                <li key={row.id}>
                  <strong>{row.title}</strong>
                  <span className="muted">
                    {' '}· {row.projectName} · <span dir="ltr">v{row.versionNumber}</span> ·{' '}
                    {agreementStatusLabel(tLabels, row.status)}
                  </span>
                  <div>{row.customerPartyName} ↔ {row.providerPartyName}</div>
                  <div>{row.scopeSummary}</div>
                  <div className="muted">
                    {intermediaryDisclosureLabel(tLabels, row.intermediaryDisclosure)}
                  </div>
                  <div className="dash-action-buttons mt-2">
                    <Link className="button ghost" href={`/support/new?agreementId=${row.id}`}>
                      {t('supportTicket')}
                    </Link>
                  </div>
                  <form action={acceptFeeTermsAction} className="journey-form mt-2">
                    <input type="hidden" name="agreementId" value={row.id} />
                    <input
                      name="feeSummary"
                      required
                      defaultValue={t('feeSummaryDefault')}
                      aria-label={t('feeSummary')}
                    />
                    <button type="submit" className="button ghost">{t('acceptFeeTerms')}</button>
                  </form>
                  {row.status === 'recorded' ? (
                    <form action={submitProviderReviewAction} className="ops-req-form mt-4">
                      <input type="hidden" name="agreementId" value={row.id} />
                      <p className="notice">{t('reviewHint')}</p>
                      <label>
                        <span>{t('rating')}</span>
                        <select name="rating" defaultValue="5" required>
                          {[5, 4, 3, 2, 1].map((value) => (
                            <option key={value} value={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>{t('quality')}</span>
                        <select name="qualityRating" defaultValue="5">
                          {[5, 4, 3, 2, 1].map((value) => (
                            <option key={value} value={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>{t('communication')}</span>
                        <select name="communicationRating" defaultValue="5">
                          {[5, 4, 3, 2, 1].map((value) => (
                            <option key={value} value={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>{t('timeliness')}</span>
                        <select name="timelinessRating" defaultValue="5">
                          {[5, 4, 3, 2, 1].map((value) => (
                            <option key={value} value={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>{t('reviewBody')}</span>
                        <textarea name="body" rows={3} maxLength={1000} />
                      </label>
                      <button className="primary" type="submit">{t('submitReview')}</button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="dash-action-buttons">
            <Link className="button ghost" href="/recommendations">{t('backRecs')}</Link>
            <Link className="button ghost" href="/projects">{t('backProjects')}</Link>
          </div>
        </>
      )}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/agreements');
