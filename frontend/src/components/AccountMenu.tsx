'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { signOutAction } from '@/lib/server/auth-actions';

export function AccountMenu({
  organizationName,
  userName
}: {
  organizationName?: string | null;
  userName?: string | null;
}) {
  const t = useTranslations('Common');
  const tHub = useTranslations('Hub');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // Stable id — avoid useId mismatches across RSC/client boundaries in the shell.
  const menuId = 'blinkera-account-menu-panel';
  const displayName = userName?.trim() || t('account');
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'B';

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="account-menu" ref={rootRef}>
      <button
        type="button"
        className="account-menu-trigger"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="account-menu-avatar" aria-hidden>{initials}</span>
        <span className="account-menu-trigger-copy">
          <span className="account-menu-trigger-label">{displayName}</span>
          {organizationName ? (
            <span className="account-menu-trigger-meta">{organizationName}</span>
          ) : null}
        </span>
        <span aria-hidden className="account-menu-caret">▾</span>
      </button>
      {open ? (
        <div id={menuId} className="account-menu-panel" role="menu">
          {organizationName ? (
            <p className="account-menu-org">{organizationName}</p>
          ) : null}
          <Link href="/account" role="menuitem" onClick={() => setOpen(false)}>
            {tHub('navOverview')}
          </Link>
          <Link href="/organizations/new" role="menuitem" onClick={() => setOpen(false)}>
            {tHub('navCreateCompany')}
          </Link>
          <Link href="/account/password" role="menuitem" onClick={() => setOpen(false)}>
            {tHub('navSecurity')}
          </Link>
          <form action={signOutAction}>
            <button type="submit" role="menuitem" className="account-menu-signout">
              {t('signOut')}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
