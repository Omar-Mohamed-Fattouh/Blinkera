import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { DashboardNav, type DashboardNavItem } from '@/components/DashboardNav';
import { DashHero } from '@/components/DashHero';
import { DashTopbarTools } from '@/components/DashTopbarTools';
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
  staffMode = 'ops',
  searchPlaceholder,
  hero = true,
  heroCompact = false,
  pageHead = true,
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
  searchPlaceholder?: string;
  /** Photo+title hero banner — on by default for every workspace page. */
  hero?: boolean;
  heroCompact?: boolean;
  /** When false with hero=false, skip the compact page head (caller renders its own). */
  pageHead?: boolean;
  children: React.ReactNode;
}) {
  const t = await getTranslations('Hub');
  const tCommon = await getTranslations('Common');
  const tNav = await getTranslations('Nav');

  const searchLabel = searchPlaceholder ?? t('searchWorkspace');

  const navItems: DashboardNavItem[] = (() => {
    // Hub + customer share one stable buyer sidebar so clicking Projects
    // (or profile/company pages) does not swap the whole navigation tree.
    if (area === 'customer' || area === 'hub') {
      return [
        { type: 'section', label: t('navSectionWorkspace') },
        { href: '/account', label: t('navHome'), exact: true, icon: 'home' },
        { href: '/projects', label: t('navProjects'), icon: 'projects' },
        { href: '/projects/new', label: t('navStartProject'), icon: 'newProject' },
        { href: '/organizations/new?kind=customer', label: t('navCreateCompany'), icon: 'createCompany' },
        { type: 'section', label: t('navSectionDecisions') },
        { href: '/recommendations', label: tNav('recommendations'), icon: 'recommendations' },
        { href: '/clarifications', label: tNav('clarifications'), icon: 'clarifications' },
        { href: '/negotiations', label: tNav('negotiations'), icon: 'negotiations' },
        { href: '/agreements', label: tNav('agreements'), icon: 'agreements' },
        { type: 'section', label: t('navSectionInbox') },
        { href: '/messages', label: tNav('messages'), icon: 'messages' },
        {
          href: '/notifications',
          label: t('navNotifications'),
          badge: unreadNotificationCount,
          icon: 'notifications'
        },
        { href: '/support', label: tNav('support'), icon: 'support' },
        { href: '/account/finance', label: tNav('accountFinance'), icon: 'finance' }
      ];
    }
    if (area === 'provider') {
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
        { href: '/messages', label: tNav('messages'), icon: 'messages' },
        { href: '/support', label: tNav('support'), icon: 'support' },
        { href: '/account/finance', label: tNav('accountFinance'), icon: 'finance' },
        {
          href: '/notifications',
          label: tNav('notifications'),
          badge: unreadNotificationCount,
          icon: 'notifications'
        }
      ];
    }
    if (area === 'ops') {
      if (staffMode === 'ceo') {
        return [
          { type: 'section', label: t('navSectionWorkspace') },
          { href: '/blinkera-ceo', label: tNav('ceoCenter'), exact: true, icon: 'ceo' },
          { type: 'section', label: t('navSectionInbox') },
          {
            href: '/notifications',
            label: tNav('notifications'),
            badge: unreadNotificationCount,
            icon: 'notifications'
          },
          { href: '/account', label: t('navOverview'), icon: 'overview' }
        ];
      }
      if (staffMode === 'finance') {
        return [
          { type: 'section', label: t('navSectionWorkspace') },
          { href: '/finance', label: tNav('finance'), exact: true, icon: 'finance' },
          { href: '/ops/audit', label: tNav('commercialAudit'), icon: 'audit' },
          { href: '/blinkera-ceo', label: tNav('ceoCenter'), icon: 'ceo' },
          { type: 'section', label: t('navSectionInbox') },
          {
            href: '/notifications',
            label: tNav('notifications'),
            badge: unreadNotificationCount,
            icon: 'notifications'
          },
          { href: '/account', label: t('navOverview'), icon: 'overview' }
        ];
      }
      if (staffMode === 'support') {
        return [
          { type: 'section', label: t('navSectionInbox') },
          { href: '/ops/inbox', label: tNav('opsInbox'), exact: true, icon: 'opsInbox' },
          { href: '/messages', label: tNav('messages'), icon: 'messages' },
          { href: '/support', label: tNav('support'), icon: 'support' },
          {
            href: '/notifications',
            label: tNav('notifications'),
            badge: unreadNotificationCount,
            icon: 'notifications'
          },
          { href: '/account', label: t('navOverview'), icon: 'overview' }
        ];
      }
      return [
        { type: 'section', label: t('navSectionWorkspace') },
        { href: '/admin', label: tNav('operationsHome'), exact: true, icon: 'opsHome' },
        { href: '/ops/inbox', label: tNav('opsInbox'), icon: 'opsInbox' },
        { href: '/messages', label: tNav('messages'), icon: 'messages' },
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
          badge: unreadNotificationCount,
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

  const heroTone =
    area === 'provider' ? 'provider' : area === 'ops' ? 'ops' : area === 'hub' ? 'hub' : 'customer';
  // Always resolve from DB when possible — session.user.image can lag after avatar upload.
  const identity = await readDashboardIdentity();
  const resolvedImage = userImage ?? identity?.userImage ?? null;

  return (
    <div className="dash-root" data-area={area}>
      <aside className="dash-sidebar" aria-label={t('dashboardNav')}>
        <div className="dash-brand">
          <Link href="/" className="dash-brand-link">
            <BrandLogo
              label={tCommon('brand')}
              size="sm"
              tone="default"
              wordmarkClassName="text-[1rem]"
            />
          </Link>
        </div>

        <DashboardNav items={navItems} />
      </aside>

      <div className="dash-main">
        <header className="dash-topbar is-slim">
          <DashTopbarTools
            searchLabel={searchLabel}
            notificationsLabel={tNav('notifications')}
            unreadNotificationCount={unreadNotificationCount}
            organizationName={organizationName}
            userName={userName}
            userEmail={userEmail}
            userImage={resolvedImage}
          />
        </header>

        <div className="dash-content">
          {hero ? (
            <DashHero
              title={title}
              lede={lede}
              tone={heroTone}
              compact={heroCompact}
            />
          ) : pageHead ? (
            <header className="dash-page-head">
              <h1 className="dash-topbar-title">{title}</h1>
              {lede ? <p className="dash-topbar-lede">{lede}</p> : null}
            </header>
          ) : null}
          {children}
        </div>
      </div>
    </div>
  );
}
