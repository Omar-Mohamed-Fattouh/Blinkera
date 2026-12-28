import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { providerSections, type ProviderSection } from '@/components/provider-ecosystem/sections';
import { AccountMenu } from '@/components/AccountMenu';
import { BrandLogo } from '@/components/BrandLogo';
import { type DashboardNavItem } from '@/components/DashboardNav';
import { DashboardSidebarChrome } from '@/components/DashboardSidebarChrome';
import type { WorkspaceArea } from '@/components/workspace';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { readProviderEntry } from '@/lib/server/provider-entry';
import { readSignupIntent } from '@/lib/server/signup-intent';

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
  providerSetup = false,
  children
}: {
  providerSetup?: boolean;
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
  const currentLocale = await getLocale();

  // Always resolve from DB when possible — gives us fresh avatar AND the user's true workspace area
  // so shared pages (profile, settings, security, support, etc.) never switch Ops/Provider to a Buyer sidebar.
  // Buyers without a company yet still keep the full customer sidebar on shared pages.
  const identity = await readDashboardIdentity();
  const ar = currentLocale === 'ar';
  const providerEntry = identity ? await readProviderEntry() : null;
  const signupIntent = identity && !identity.organizationId ? await readSignupIntent() : null;
  const pendingProvider = Boolean(
    providerEntry && !providerEntry.exists &&
    (providerSetup || (area === 'hub' && !identity?.organizationId && signupIntent === 'provider'))
  );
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
    if (pendingProvider) {
      return [
        { type: 'section', label: ar ? 'مساحة عمل المورد' : 'Provider workspace' },
        { href: '/provider-start', label: ar ? 'التسجيل كمورد' : 'Register as a provider', icon: 'onboarding' },
        { href: '/account/profile', label: ar ? 'الملف الشخصي' : 'Personal profile', icon: 'company' },
        { type: 'section', label: t('navSectionInbox') },
        { href: '/notifications', label: t('navNotifications'), badge: resolvedUnreadNotifications, icon: 'notifications' },
        { href: '/support', label: tNav('support'), icon: 'support' },
        { href: '/account?switch=1', label: ar ? 'كل مساحات العمل' : 'All workspaces', icon: 'home' }
      ];
    }
    if (resolvedArea === 'customer') {
      return [
        { type: 'section', label: t('navSectionWorkspace') },
        { href: '/projects', label: t('navProjects'), icon: 'projects' },
        { href: '/discover', label: t('navDiscovery'), icon: 'discovery' },
        { href: '/projects/new', label: t('navStartProject'), icon: 'newProject' },
        { type: 'section', label: t('navSectionDecisions') },
        { href: '/recommendations', label: tNav('recommendations'), icon: 'recommendations' },
        { href: '/provider-deals', label: currentLocale === 'ar' ? 'عروض الموردين والتعاون' : 'Provider proposals and engagements', icon: 'proposals' },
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
      const providerLabel = (key: ProviderSection) => {
        const section = providerSections.find((item) => item.key === key)!;
        return currentLocale === 'ar' ? section.ar : section.en;
      };
      return [
        { type: 'section', label: t('navSectionWorkspace') },
        { href: '/provider/workspace/overview', label: providerLabel('overview'), exact: true, icon: 'overview' },
        { type: 'section', label: t('navSectionMarketplace') },
        { href: '/provider/workspace/opportunities', label: providerLabel('opportunities'), icon: 'opportunities' },
        { href: '/provider/workspace/assistant', label: providerLabel('assistant'), icon: 'aiOpportunities' },
        { href: '/provider/workspace/deals', label: providerLabel('deals'), icon: 'proposals' },
        { type: 'section', label: t('navSectionCompany') },
        { href: '/provider/workspace/onboarding', label: providerLabel('onboarding'), icon: 'onboarding' },
        { href: '/provider/workspace/profile', label: providerLabel('profile'), exact: true, icon: 'company' },
        { href: '/provider/workspace/catalog', label: providerLabel('catalog'), icon: 'company' },
        { href: '/provider/workspace/capabilities', label: providerLabel('capabilities'), icon: 'company' },
        { href: '/provider/workspace/experience', label: providerLabel('experience'), icon: 'portfolio' },
        { href: '/provider/workspace/portfolio', label: providerLabel('portfolio'), icon: 'portfolio' },
        { href: '/provider/workspace/verification', label: providerLabel('verification'), icon: 'documents' },
        { href: '/provider/workspace/reputation', label: providerLabel('reputation'), icon: 'portfolio' },
        { type: 'section', label: t('navSectionInbox') },
        {
          href: '/messages',
          label: tNav('messages'),
          badge: resolvedUnreadMessages,
          icon: 'messages'
        },
        { href: '/support', label: tNav('support'), icon: 'support' },
        { href: '/provider/workspace/billing', label: providerLabel('billing'), icon: 'billing' },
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
        { href: '/admin/providers', label: currentLocale === 'ar' ? 'إدارة الموردين' : 'Provider management', icon: 'company' },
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

  if (identity && providerEntry && !pendingProvider) {
    if (resolvedArea === 'customer') {
      const entry: DashboardNavItem[] = [
        { type: 'section', label: ar ? 'الموردون' : 'Providers' },
        {
          href: providerEntry.href,
          label: providerEntry.exists
            ? (ar ? 'مساحة عمل المورد' : 'Provider workspace')
            : (ar ? 'التسجيل كمورد' : 'Register as a provider'),
          icon: 'company'
        }
      ];
      if (!identity.organizationId) navItems.unshift(...entry);
      else navItems.push(...entry);
    } else if (resolvedArea === 'provider') {
      navItems.push({
        href: '/account?switch=1',
        label: ar ? 'تبديل مساحة العمل' : 'Switch workspace',
        icon: 'home'
      });
    }
  }

  const resolvedImage = userImage ?? identity?.userImage ?? null;
  const companyProfileHref = pendingProvider
    ? '/provider-start'
    : resolvedArea === 'customer'
      ? '/account/company-profile'
      : resolvedArea === 'provider'
        ? (providerEntry?.exists ? providerEntry.profileHref : '/provider/workspace/profile')
        : null;

  const brandHref = pendingProvider
    ? '/provider-start'
    : resolvedArea === 'ops'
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
        eager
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
      providerLink={providerEntry && !providerEntry.platform ? {
        href: providerEntry.exists ? providerEntry.profileHref : providerEntry.href,
        label: providerEntry.exists
          ? (ar ? 'ملف نشاط المورد' : 'Provider business profile')
          : (ar ? 'التسجيل كمورد' : 'Register as a provider')
      } : null}
      profileIncomplete={!pendingProvider && resolvedArea === 'customer' && !identity?.organizationId}
    />
  );

  return (
    <DashboardSidebarChrome
      brand={brand}
      items={navItems}
      sidebarFooter={sidebarFooter}
    >
      <main id="workspace-main" tabIndex={-1} className={flush ? 'dash-content dash-content-flush' : 'dash-content'}>
        {hero || pageHead ? (
          <header className="dash-page-head">
            <h1 className="dash-topbar-title">{title}</h1>
            {lede ? <p className="dash-topbar-lede">{lede}</p> : null}
          </header>
        ) : null}
        {children}
      </main>
    </DashboardSidebarChrome>
  );
}
