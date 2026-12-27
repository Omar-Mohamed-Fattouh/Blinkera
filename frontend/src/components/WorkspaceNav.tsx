'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { AccountMenu } from '@/components/AccountMenu';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import {
  marketingSignedInNavForRole,
  workspaceLabels,
  workspaceNav,
  type WorkspaceArea
} from '@/components/workspace';

export function WorkspaceNav({
  area,
  signedIn,
  signedInArea = 'hub',
  signedInStaffMode = 'ops',
  companyProfileHref = null,
  activeOrganizationName,
  userName,
  userEmail,
  userImage,
  unreadNotificationCount = 0,
  labels
}: {
  area: WorkspaceArea;
  signedIn: boolean;
  signedInArea?: 'customer' | 'provider' | 'ops' | 'hub';
  signedInStaffMode?: 'ops' | 'ceo' | 'finance' | 'support';
  companyProfileHref?: string | null;
  activeOrganizationName?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  userImage?: string | null;
  unreadNotificationCount?: number;
  labels: Record<string, string>;
}) {
  const tCommon = useTranslations('Common');
  const tWorkspace = useTranslations('Workspace');
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const isPublicNav = area === 'marketing' || area === 'auth';

  // Signed-out auth/ops headers still get marketing links so mobile menu is not empty.
  const sourceLinks =
    area === 'ops'
      ? []
      : !signedIn
        ? (area === 'marketing' || area === 'auth' ? workspaceNav.marketing : [])
        : area === 'marketing'
          ? marketingSignedInNavForRole(signedInArea, signedInStaffMode)
          : area === 'auth'
            ? []
            : workspaceNav[area];
  const links = sourceLinks
    .filter((link) => {
      if (signedIn && (link.href === '/login' || link.href === '/register' || link.href === '/join')) {
        return false;
      }
      const internal = /^\/(ops|platform|admin|blinkera-ceo|finance)(\/|$|\?)/.test(link.href);
      if (internal && (!signedIn || signedInArea !== 'ops')) {
        return false;
      }
      return true;
    })
    .map((link) => ({
      ...link,
      label: labels[link.labelKey] ?? link.labelKey
    }));

  const signedOutTools = area === 'ops' ? (
    <Link href="/login" className="button ghost" onClick={() => setOpen(false)}>
      {tCommon('signIn')}
    </Link>
  ) : (
    <>
      <Link href="/login" className="button ghost" onClick={() => setOpen(false)}>
        {tCommon('signIn')}
      </Link>
      <Link href="/join" className="button primary" onClick={() => setOpen(false)}>
        {tCommon('createAccount')}
      </Link>
    </>
  );

  const mobilePanelAuth = signedIn ? (
    <AccountMenu
      variant="inline"
      hideLanguage
      organizationName={activeOrganizationName}
      userName={userName}
      userEmail={userEmail}
      userImage={userImage}
      companyProfileHref={companyProfileHref}
      onNavigate={() => setOpen(false)}
    />
  ) : (
    signedOutTools
  );

  return (
    <div className="workspace-nav">
      <button
        type="button"
        className="nav-toggle button ghost"
        aria-expanded={open}
        aria-controls="workspace-nav-panel"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? tCommon('closeMenu') : tCommon('menu')}
      </button>

      <nav
        id="workspace-nav-panel"
        className={`workspace-nav-panel${open ? ' is-open' : ''}`}
        aria-label={tWorkspace(workspaceLabels[area === 'ops' && (!signedIn || signedInArea !== 'ops') ? 'marketing' : area])}
      >
        {links.map((link) => {
          const isActive = isPublicNav && pathname === link.href.split(/[?#]/)[0];
          return (
            <Link
              key={`${link.href}-${link.labelKey}`}
              href={link.href}
              className={`workspace-nav-link${isPublicNav ? ' public-nav-link' : ''}${isActive ? ' is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              {link.label}
              {link.href === '/notifications' && unreadNotificationCount > 0 ? (
                <span className="nav-unread-count" aria-label={`${unreadNotificationCount} unread`}>
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              ) : null}
            </Link>
          );
        })}

        <div className="workspace-nav-tools workspace-nav-tools-mobile">
          <div className="workspace-nav-lang-row">
            <span className="workspace-nav-lang-label">{tCommon('language')}</span>
            <LanguageSwitcher variant="segment" />
          </div>
          {mobilePanelAuth}
        </div>
      </nav>

      {/* Desktop-only chrome. Mobile keeps everything inside the panel. */}
      <div className="workspace-nav-always">
        {!signedIn || area === 'marketing' || area === 'auth' ? <LanguageSwitcher /> : null}
        <div className="workspace-nav-always-auth">
          {signedIn ? (
            <AccountMenu
              hideLanguage={area === 'marketing' || area === 'auth'}
              organizationName={activeOrganizationName}
              userName={userName}
              userEmail={userEmail}
              userImage={userImage}
              companyProfileHref={companyProfileHref}
            />
          ) : (
            signedOutTools
          )}
        </div>
      </div>
    </div>
  );
}
