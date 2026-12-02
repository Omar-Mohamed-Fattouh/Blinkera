'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { AccountMenu } from '@/components/AccountMenu';
import {
  marketingSignedInNav,
  workspaceLabels,
  workspaceNav,
  type WorkspaceArea
} from '@/components/workspace';

export function WorkspaceNav({
  area,
  signedIn,
  activeOrganizationName,
  unreadNotificationCount = 0,
  labels
}: {
  area: WorkspaceArea;
  signedIn: boolean;
  activeOrganizationName?: string | null;
  unreadNotificationCount?: number;
  labels: Record<string, string>;
}) {
  const tCommon = useTranslations('Common');
  const tWorkspace = useTranslations('Workspace');
  const [open, setOpen] = useState(false);

  // AuthShell + /ops gate pages use SiteHeader. Desk links belong in DashboardShell only.
  // Never dump ops/customer/provider desk nav (or raw keys) into login/gate headers.
  const sourceLinks =
    area === 'auth' || area === 'ops'
      ? []
      : !signedIn
        ? (area === 'marketing' ? workspaceNav.marketing : [])
        : area === 'marketing'
          ? marketingSignedInNav
          : workspaceNav[area];
  const links = sourceLinks
    .filter((link) => {
      if (signedIn && (link.href === '/login' || link.href === '/register' || link.href === '/join')) {
        return false;
      }
      return true;
    })
    .map((link) => ({
      ...link,
      label: labels[link.labelKey] ?? link.labelKey
    }));

  const authTools = signedIn ? (
    <AccountMenu organizationName={activeOrganizationName} />
  ) : area === 'ops' ? (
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

  return (
    <div className="workspace-nav">
      <div className="workspace-nav-always">
        <LanguageSwitcher />
        <div
          className={`workspace-nav-always-auth${links.length === 0 ? ' is-visible' : ''}`}
        >
          {authTools}
        </div>
      </div>

      {links.length > 0 ? (
        <button
          type="button"
          className="nav-toggle button ghost"
          aria-expanded={open}
          aria-controls="workspace-nav-panel"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? tCommon('closeMenu') : tCommon('menu')}
        </button>
      ) : null}

      {links.length > 0 ? (
        <nav
          id="workspace-nav-panel"
          className={`workspace-nav-panel${open ? ' is-open' : ''}`}
          aria-label={tWorkspace(workspaceLabels[area])}
        >
          {links.map((link) => (
            <Link
              key={`${link.href}-${link.labelKey}`}
              href={link.href}
              className="workspace-nav-link"
              onClick={() => setOpen(false)}
            >
              {link.label}
              {link.href === '/notifications' && unreadNotificationCount > 0 ? (
                <span className="nav-unread-count" aria-label={`${unreadNotificationCount} unread`}>
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              ) : null}
            </Link>
          ))}

          <div className="workspace-nav-tools workspace-nav-tools-mobile">
            {authTools}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
