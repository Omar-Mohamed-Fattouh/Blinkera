import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getCommissionPolicyDetailForOps } from '@blinkera/database/commerce';
import { DEMO_PROGRESSIVE_EGP_TIERS, type CommissionTier } from '@blinkera/domain/commerce';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { createCommissionPolicyVersionAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { requirePlatformFinanceWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

function parseTiersJson(raw: string): CommissionTier[] {
  try {
    const parsed = JSON.parse(raw) as CommissionTier[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default async function FinancePolicyDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; policyId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, policyId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await requirePlatformFinanceWorkspace(`/finance/policies/${policyId}`);
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const detail = await getCommissionPolicyDetailForOps(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId, policyId }
  );
  if (detail.status !== 'ok') {
    await redirectLocalized('/finance');
    throw new Error('Policy unavailable');
  }

  const latestTiers =
    detail.policy.kind === 'PROGRESSIVE_TIERS' && detail.versions[0]
      ? parseTiersJson(detail.versions[0].tiersJson)
      : DEMO_PROGRESSIVE_EGP_TIERS;
  const defaultTiersText = JSON.stringify(latestTiers, null, 2);

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={`${t('policyDetailTitle')}: ${detail.policy.name}`}
      lede={t('policyDetailLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="muted">
        {detail.policy.kind} · {detail.policy.party} · {detail.policy.currency}
        <span> · {detail.policy.id}</span>
      </p>

      <section className="mt-6">
        <h2>{t('versionsTitle')}</h2>
        {detail.versions.length === 0 ? (
          <p className="muted">{t('emptyVersions')}</p>
        ) : (
          <ul className="stack-list">
            {detail.versions.map((version) => {
              const tiers = parseTiersJson(version.tiersJson);
              return (
                <li key={version.id}>
                  <strong>v{version.versionNumber}</strong>
                  <span className="muted"> · {version.kind} · {version.currency} · {version.createdAt.toISOString()}</span>
                  {version.notes ? <div className="muted">{version.notes}</div> : null}
                  {tiers.length > 0 ? (
                    <table className="data-table mt-2">
                      <thead>
                        <tr>
                          <th>{t('tierUpTo')}</th>
                          <th>{t('tierRate')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tiers.map((tier, index) => (
                          <tr key={`${version.id}-${index}`}>
                            <td>{tier.upToAmount ?? '∞'}</td>
                            <td>{tier.ratePercent}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="muted mt-2">
                      {version.percentageRate
                        ? `${version.percentageRate}%`
                        : version.fixedAmount
                          ? version.fixedAmount
                          : '—'}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {detail.policy.kind === 'PROGRESSIVE_TIERS' || detail.versions.some((row) => row.kind === 'PROGRESSIVE_TIERS') ? (
        <section className="mt-8">
          <h2>{t('newVersionTitle')}</h2>
          <p className="muted">{t('tiersFormatHint')}</p>
          <form action={createCommissionPolicyVersionAction} className="journey-form dash-panel">
            <input type="hidden" name="policyId" value={detail.policy.id} />
            <div className="field">
              <label htmlFor="currency">{t('currency')}</label>
              <input id="currency" name="currency" defaultValue={detail.policy.currency} required maxLength={3} />
            </div>
            <div className="field">
              <label htmlFor="tiers">{t('tiersSchedule')}</label>
              <textarea id="tiers" name="tiers" rows={10} required defaultValue={defaultTiersText} />
            </div>
            <div className="field">
              <label htmlFor="notes">{t('notes')}</label>
              <input id="notes" name="notes" maxLength={1000} />
            </div>
            <button type="submit" className="primary">{t('savePolicyVersion')}</button>
          </form>
        </section>
      ) : null}

      <div className="dash-action-buttons mt-6">
        <Link href="/finance" className="button ghost">{t('financeTitle')}</Link>
      </div>
    </DashboardShell>
  );
}
