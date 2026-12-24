import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { AccountMenu } from '@/components/AccountMenu';
import { BrandLogo } from '@/components/BrandLogo';
import { type DashboardNavItem } from '@/components/DashboardNav';
import { DashboardSidebarChrome } from '@/components/DashboardSidebarChrome';
import type { WorkspaceArea } from '@/components/workspace';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export async function DashboardShell({
  title,
  lede,
  area = 'hub',
  userName,
  userEmail,
  userImage = null,
  organizationName,
  unreadNotificationCount = 0,
  staffMode,
  hero = true,
  pageHead = true,
  flush = false,
  children
}: {
  title: string;
  lede: string;
  area?: Exclude<WorkspaceArea, 'marketing' | 'auth'>;
  userName: string;
  userEmail: string;
  userImage?: string | null;
  organizationName?: string | null;
  unreadNotificationCount?: number;
  /** Reserved for guided beginner chrome; callers may still pass it. */
  beginnerMode?: boolean;
  /** Ops / CEO / Finance / Support staff nav trees. */
  staffMode?: 'ops' | 'ceo' | 'finance' | 'support';
  /** Photo+title hero banner — on by default for every workspace page. */
  hero?: boolean;
  heroCompact?: boolean;
  /** When false with hero=false, skip the compact page head (caller renders its own). */
  pageHead?: boolean;
  /** When true, remove outer content padding/max-width for edge-to-edge workspaces. */
  flush?: boolean;
  children: React.ReactNode;
}) {
  const t = await getTranslations('Hub');
  const tCommon = await getTranslations('Common');
  const tNav = await getTranslations('Nav');

  // Always resolve from DB when possible — gives us fresh avatar AND the user's true workspace area
  // so shared pages (profile, settings, security, support, etc.) never switch Ops/Provider to a Buyer sidebar.
  // Buyers without a company yet still keep the full customer sidebar on shared pages.
  const identity = await readDashboardIdentity();
  const resolvedArea =
    area === 'hub'
      ? identity?.workspaceArea === 'hub' || !identity?.workspaceArea
        ? 'customer'
        : identity.workspaceArea
      : area;
  const resolvedStaffMode = staffMode ?? identity?.staffMode ?? 'ops';
  const resolvedUnreadNotifications = identity?.unreadNotificationCount ?? unreadNotificationCount;
  const resolvedUnreadMessages = identity?.unreadMessageCount ?? 0;

  const navItems: DashboardNavItem[] = (() => {
    if (resolvedArea === 'customer') {
      return [
        { type: 'section', label: t('navSectionWorkspace') },
        { href: '/projects', label: t('navProjects'), icon: 'projects' },
        { href: '/discover', label: t('navDiscovery'), icon: 'discovery' },
        { href: '/projects/new', label: t('navStartProject'), icon: 'newProject' },
        { type: 'section', label: t('navSectionDecisions') },
        { href: '/recommendations', label: tNav('recommendations'), icon: 'recommendations' },
        { href: '/clarifications', label: tNav('clarifications'), icon: 'clarifications' },
        { href: '/negotiations', label: tNav('negotiations'), icon: 'negotiations' },
        { href: '/agreements', label: tNav('agreements'), icon: 'agreements' },
        { type: 'section', label: t('navSectionInbox') },
        {
          href: '/messages',
          label: tNav('messages'),
          badge: resolvedUnreadMessages,
          icon: 'messages'
        },
        {
          href: '/notifications',
          label: t('navNotifications'),
          badge: resolvedUnreadNotifications,
          icon: 'notifications'
        },
        { href: '/support', label: tNav('support'), icon: 'support' },
        { href: '/billing', label: tNav('billing'), icon: 'billing' },
        { href: '/account/finance', label: tNav('accountFinance'), icon: 'finance' }
      ];
    }
    if (resolvedArea === 'provider') {
      return [
        { type: 'section', label: t('navSectionWorkspace') },
        { href: '/provider/overview', label: t('navOverview'), exact: true, icon: 'overview' },
        { type: 'section', label: t('navSectionMarketplace') },
        { href: '/opportunities', label: tNav('opportunities'), icon: 'opportunities' },
        { href: '/provider/recommendations', label: tNav('aiOpportunities'), icon: 'aiOpportunities' },
        { href: '/proposals', label: tNav('myProposals'), icon: 'proposals' },
        { type: 'section', label: t('navSectionCompany') },
        { href: '/provider/onboarding', label: tNav('providerOnboarding'), icon: 'onboarding' },
        { href: '/provider', label: tNav('companyProfile'), exact: true, icon: 'company' },
        { href: '/provider/portfolio', label: tNav('providerPortfolio'), icon: 'portfolio' },
        { href: '/provider/documents', label: tNav('providerDocuments'), icon: 'documents' },
        { type: 'section', label: t('navSectionInbox') },
        {
          href: '/messages',
          label: tNav('messages'),
          badge: resolvedUnreadMessages,
          icon: 'messages'
        },
        { href: '/support', label: tNav('support'), icon: 'support' },
        { href: '/billing', label: tNav('billing'), icon: 'billing' },
        { href: '/account/finance', label: tNav('accountFinance'), icon: 'finance' },
        {
          href: '/notifications',
          label: tNav('notifications'),
          badge: resolvedUnreadNotifications,
          icon: 'notifications'
        }
      ];
    }
    if (resolvedArea === 'ops') {
      if (resolvedStaffMode === 'ceo') {
        return [
          { type: 'section', label: t('navSectionWorkspace') },
          { href: '/blinkera-ceo', label: tNav('ceoCenter'), exact: true, icon: 'ceo' },
          { type: 'section', label: t('navSectionInbox') },
          {
            href: '/notifications',
            label: tNav('notifications'),
            badge: resolvedUnreadNotifications,
            icon: 'notifications'
          },
          { href: '/account', label: t('navOverview'), icon: 'overview' }
        ];
      }
      if (resolvedStaffMode === 'finance') {
        return [
          { type: 'section', label: t('navSectionWorkspace') },
          { href: '/finance', label: tNav('finance'), exact: true, icon: 'finance' },
          { href: '/ops/audit', label: tNav('commercialAudit'), icon: 'audit' },
          { href: '/blinkera-ceo', label: tNav('ceoCenter'), icon: 'ceo' },
          { type: 'section', label: t('navSectionInbox') },
          {
            href: '/notifications',
            label: tNav('notifications'),
            badge: resolvedUnreadNotifications,
            icon: 'notifications'
          },
          { href: '/account', label: t('navOverview'), icon: 'overview' }
        ];
      }
      if (resolvedStaffMode === 'support') {
        return [
          { type: 'section', label: t('navSectionInbox') },
          { href: '/ops/inbox', label: tNav('opsInbox'), exact: true, icon: 'opsInbox' },
          {
            href: '/messages',
            label: tNav('messages'),
            badge: resolvedUnreadMessages,
            icon: 'messages'
          },
          { href: '/support', label: tNav('support'), icon: 'support' },
          {
            href: '/notifications',
            label: tNav('notifications'),
            badge: resolvedUnreadNotifications,
            icon: 'notifications'
          },
          { href: '/account', label: t('navOverview'), icon: 'overview' }
        ];
      }
      return [
        { type: 'section', label: t('navSectionWorkspace') },
        { href: '/platform', label: tNav('platformHome'), exact: true, icon: 'platform' },
        { href: '/admin', label: tNav('operationsHome'), icon: 'opsHome' },
        { href: '/ops/inbox', label: tNav('opsInbox'), icon: 'opsInbox' },
        {
          href: '/messages',
          label: tNav('messages'),
          badge: resolvedUnreadMessages,
          icon: 'messages'
        },
        { type: 'section', label: t('navSectionMarketplace') },
        { href: '/admin/opportunities', label: tNav('adminOpportunities'), icon: 'opportunities' },
        { href: '/admin/proposals', label: tNav('adminProposals'), icon: 'proposals' },
        { type: 'section', label: t('navSectionPlatform') },
        { href: '/admin/commerce', label: tNav('adminCommerce'), icon: 'commerce' },
        { href: '/admin/platform', label: tNav('platformAdmin'), icon: 'platform' },
        { href: '/finance', label: tNav('finance'), icon: 'finance' },
        { href: '/admin/verification', label: tNav('adminVerification'), icon: 'verification' },
        { href: '/blinkera-ceo', label: tNav('ceoCenter'), icon: 'ceo' },
        { type: 'section', label: t('navSectionInbox') },
        {
          href: '/notifications',
          label: tNav('notifications'),
          badge: resolvedUnreadNotifications,
          icon: 'notifications'
        },
        { href: '/account', label: t('navOverview'), icon: 'overview' }
      ];
    }
    // Fallback for unexpected areas; hub/customer already covered above.
    return [
      { type: 'section', label: t('navSectionWorkspace') },
      { href: '/account', label: t('navHome'), exact: true, icon: 'home' },
      { href: '/notifications', label: t('navNotifications'), badge: unreadNotificationCount, icon: 'notifications' }
    ];
  })();

  const resolvedImage = userImage ?? identity?.userImage ?? null;
  const companyProfileHref =
    resolvedArea === 'customer'
      ? '/account/company-profile'
      : resolvedArea === 'provider'
        ? '/provider'
        : null;

  const brandHref =
    resolvedArea === 'ops'
      ? resolvedStaffMode === 'ceo'
        ? '/blinkera-ceo'
        : resolvedStaffMode === 'finance'
          ? '/finance'
          : resolvedStaffMode === 'support'
            ? '/ops/inbox'
            : '/platform'
      : resolvedArea === 'provider'
        ? '/provider/overview'
        : resolvedArea === 'customer'
          ? '/projects'
          : '/account';

  const brand = (
    <Link href={brandHref} className="dash-brand-link">
      <BrandLogo
        label={tCommon('brand')}
        size="sm"
        tone="default"
        wordmarkClassName="text-[1rem]"
      />
    </Link>
  );

  const sidebarFooter = (
    <AccountMenu
      variant="rail"
      organizationName={organizationName}
      userName={userName}
      userEmail={userEmail}
      userImage={resolvedImage}
      companyProfileHref={companyProfileHref}
      profileIncomplete={resolvedArea === 'customer' && !identity?.organizationId}
    />
  );

  return (
    <DashboardSidebarChrome
      brand={brand}
      items={navItems}
      sidebarFooter={sidebarFooter}
    >
      <div className={flush ? 'dash-content dash-content-flush' : 'dash-content'}>
        {hero || pageHead ? (
          <header className="dash-page-head">
            <h1 className="dash-topbar-title">{title}</h1>
            {lede ? <p className="dash-topbar-lede">{lede}</p> : null}
          </header>
        ) : null}
        {children}
      </div>
    </DashboardSidebarChrome>
  );
}
