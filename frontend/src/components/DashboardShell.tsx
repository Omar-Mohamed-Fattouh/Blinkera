import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { AccountMenu } from '@/components/AccountMenu';
import { DashboardNav, type DashboardNavItem } from '@/components/DashboardNav';
import type { WorkspaceArea } from '@/components/workspace';

export async function DashboardShell({
  title,
  lede,
  area = 'hub',
  userName,
  userEmail,
  organizationName,
  unreadNotificationCount = 0,
  beginnerMode = false,
  staffMode = 'ops',
  children
}: {
  title: string;
  lede: string;
  area?: Exclude<WorkspaceArea, 'marketing' | 'auth'>;
  userName: string;
  userEmail: string;
  organizationName?: string | null;
  unreadNotificationCount?: number;
  beginnerMode?: boolean;
  /** Ops / CEO / Finance / Support staff nav trees. */
  staffMode?: 'ops' | 'ceo' | 'finance' | 'support';
  children: React.ReactNode;
}) {
  const t = await getTranslations('Hub');
  const tCommon = await getTranslations('Common');
  const tNav = await getTranslations('Nav');
  const tWorkspace = await getTranslations('Workspace');

  const areaLabel = tWorkspace(
    area === 'customer' ? 'customer' : area === 'provider' ? 'provider' : area === 'ops' ? 'ops' : 'hub'
  );

  const navItems: DashboardNavItem[] = (() => {
    if (area === 'customer') {
      return [
        { href: '/account', label: t('navOverview'), exact: true },
        {
          href: '/projects',
          label: tNav('myProjects'),
          children: [
            { href: '/projects', label: tNav('myProjects'), exact: true },
            { href: '/projects/new', label: tNav('newProject') }
          ]
        },
        {
          href: '/recommendations',
          label: tNav('decisions'),
          children: [
            { href: '/clarifications', label: tNav('clarifications') },
            { href: '/recommendations', label: tNav('recommendations') },
            { href: '/negotiations', label: tNav('negotiations') },
            { href: '/agreements', label: tNav('agreements') },
            { href: '/support', label: tNav('support') },
            { href: '/account/finance', label: tNav('accountFinance') }
          ]
        },
        { href: '/notifications', label: tNav('notifications'), badge: unreadNotificationCount }
      ];
    }
    if (area === 'provider') {
      return [
        { href: '/provider/overview', label: t('navOverview'), exact: true },
        {
          href: '/opportunities',
          label: tNav('marketplace'),
          children: [
            { href: '/opportunities', label: tNav('opportunities') },
            { href: '/provider/recommendations', label: tNav('aiOpportunities') },
            { href: '/proposals', label: tNav('myProposals') }
          ]
        },
        {
          href: '/provider',
          label: tNav('companyProfile'),
          children: [
            { href: '/provider/onboarding', label: tNav('providerOnboarding') },
            { href: '/provider', label: tNav('companyProfile'), exact: true },
            { href: '/provider/portfolio', label: tNav('providerPortfolio') },
            { href: '/provider/documents', label: tNav('providerDocuments') }
          ]
        },
        { href: '/support', label: tNav('support') },
        { href: '/account/finance', label: tNav('accountFinance') },
        { href: '/notifications', label: tNav('notifications'), badge: unreadNotificationCount }
      ];
    }
    if (area === 'ops') {
      if (staffMode === 'ceo') {
        return [
          { href: '/blinkera-ceo', label: tNav('ceoCenter'), exact: true },
          { href: '/notifications', label: tNav('notifications'), badge: unreadNotificationCount },
          { href: '/account', label: t('navOverview') }
        ];
      }
      if (staffMode === 'finance') {
        return [
          { href: '/finance', label: tNav('finance'), exact: true },
          { href: '/ops/audit', label: tNav('commercialAudit') },
          { href: '/blinkera-ceo', label: tNav('ceoCenter') },
          { href: '/notifications', label: tNav('notifications'), badge: unreadNotificationCount },
          { href: '/account', label: t('navOverview') }
        ];
      }
      if (staffMode === 'support') {
        return [
          { href: '/ops/inbox', label: tNav('opsInbox'), exact: true },
          { href: '/support', label: tNav('support') },
          { href: '/notifications', label: tNav('notifications'), badge: unreadNotificationCount },
          { href: '/account', label: t('navOverview') }
        ];
      }
      return [
        { href: '/admin', label: tNav('operationsHome'), exact: true },
        { href: '/ops/inbox', label: tNav('opsInbox') },
        {
          href: '/admin/opportunities',
          label: tNav('marketplace'),
          children: [
            { href: '/admin/opportunities', label: tNav('adminOpportunities') },
            { href: '/admin/proposals', label: tNav('adminProposals') }
          ]
        },
        { href: '/admin/commerce', label: tNav('adminCommerce') },
        { href: '/admin/platform', label: tNav('platformAdmin') },
        { href: '/finance', label: tNav('finance') },
        { href: '/admin/verification', label: tNav('adminVerification') },
        { href: '/blinkera-ceo', label: tNav('ceoCenter') },
        { href: '/notifications', label: tNav('notifications'), badge: unreadNotificationCount },
        { href: '/account', label: t('navOverview') }
      ];
    }
    if (beginnerMode) {
      return [
        { href: '/account', label: t('navHome'), exact: true },
        { href: '/start', label: t('navGuided') },
        { href: '/organizations/new?kind=customer', label: t('navCreateCompany') }
      ];
    }
    return [
      { href: '/account', label: t('navHome'), exact: true },
      { href: '/organizations/new?kind=customer', label: t('navCreateCompany') },
      { href: '/projects/new', label: t('navStartProject') },
      { href: '/projects', label: t('navProjects') },
      { href: '/notifications', label: t('navNotifications'), badge: unreadNotificationCount }
    ];
  })();

  return (
    <div className="dash-root">
      <aside className="dash-sidebar" aria-label={t('dashboardNav')}>
        <div className="dash-brand">
          <Link href="/" className="dash-brand-link">
            <BrandLogo
              label={tCommon('brand')}
              size="md"
              tone="default"
              wordmarkClassName="text-[1.15rem]"
            />
          </Link>
          <p className="dash-brand-sub">{areaLabel}</p>
        </div>

        <DashboardNav items={navItems} />

        <div className="dash-sidebar-user">
          <p className="dash-sidebar-user-name">{userName}</p>
          <p className="dash-sidebar-user-email">{userEmail}</p>
          <p className="dash-sidebar-user-org">
            {organizationName || t('noneSelected')}
          </p>
        </div>
      </aside>

      <div className="dash-main">
        <header className="dash-topbar">
          <div className="dash-topbar-copy">
            <p className="dash-topbar-kicker">{areaLabel}</p>
            <h1 className="dash-topbar-title">{title}</h1>
            <p className="dash-topbar-lede">{lede}</p>
          </div>
          <div className="dash-topbar-tools">
            <LanguageSwitcher />
            <AccountMenu
              organizationName={organizationName}
              userName={userName}
            />
          </div>
        </header>

        <div className="dash-content">{children}</div>
      </div>
    </div>
  );
}
