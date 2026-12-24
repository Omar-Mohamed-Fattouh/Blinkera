import { getTranslations } from 'next-intl/server';
import { AuthShell } from './AuthShell';
import { DashboardShell } from './DashboardShell';
import { Link } from '@/i18n/navigation';
import type { WorkspaceArea } from '@/components/workspace';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export async function WorkspaceNotice({
  title,
  status,
  area = 'hub'
}: {
  title: string;
  status: 'unconfigured' | 'unavailable' | 'unverified' | 'no_organization' | 'anonymous';
  area?: WorkspaceArea;
}) {
  const t = await getTranslations('Notices');
  const tCommon = await getTranslations('Common');
  const tHub = await getTranslations('Hub');
  const isBuyerOnboarding = status === 'no_organization' && area !== 'provider';
  const message = isBuyerOnboarding ? t('noBuyerOrganization') : {
    unconfigured: t('unconfigured'),
    unavailable: t('unavailable'),
    unverified: t('unverified'),
    no_organization: t('noOrganization'),
    anonymous: t('unverified')
  }[status];

  const dashArea = area === 'customer' || area === 'provider' || area === 'ops' ? area : 'hub';
  const identity = status === 'anonymous' || status === 'unconfigured'
    ? null
    : await readDashboardIdentity();

  const action = status === 'no_organization' ? (
    <div className="dash-action-buttons">
      <Link
        className="button primary"
        href={area === 'provider' ? '/organizations/new?kind=provider' : '/projects/new'}
      >
        {area === 'provider' ? tHub('startAsProvider') : tHub('startAsBuyer')}
      </Link>
      <Link className="button ghost" href="/join">
        {tCommon('createAccount')}
      </Link>
    </div>
  ) : (
    <p><Link className="button ghost" href="/account">{tCommon('openHub')}</Link></p>
  );

  if (!identity) {
    return (
      <AuthShell title={title} lede={message} area={area === 'marketing' ? 'hub' : area}>
        {action}
      </AuthShell>
    );
  }

  return (
    <DashboardShell
      area={dashArea}
      title={title}
      lede={message}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <section className="dash-action-banner">
        <div>
          <p className="dash-action-kicker">{tHub('nextStepLabel')}</p>
          <h2 className="dash-action-title">{title}</h2>
          <p className="dash-action-copy">{message}</p>
        </div>
        {action}
      </section>
      {status === 'no_organization' && area !== 'provider' ? (
        <section className="dash-action-banner" aria-label={t('onboardingKicker')}>
          <div>
            <p className="dash-action-kicker">{t('onboardingKicker')}</p>
            <ol className="journey-steps">
              <li>
                <strong>{t('onboardingStep1Title')}</strong> — {t('onboardingStep1Body')}
              </li>
              <li>
                <strong>{t('onboardingStep2Title')}</strong> — {t('onboardingStep2Body')}
              </li>
              <li>
                <strong>{t('onboardingStep3Title')}</strong> — {t('onboardingStep3Body')}
              </li>
            </ol>
            <p className="dash-action-copy">{t('onboardingNote')}</p>
          </div>
        </section>
      ) : null}
    </DashboardShell>
  );
}
