'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightOnRectangleIcon,
  BuildingOffice2Icon,
  ChevronUpIcon,
  Cog6ToothIcon,
  KeyIcon,
  UserCircleIcon
} from '@heroicons/react/24/outline';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { signOutAction } from '@/lib/server/auth-actions';
import { userInitials } from '@/lib/user-initials';

function AccountAvatar({
  userImage,
  initials
}: {
  userImage?: string | null;
  initials: string;
}) {
  const [broken, setBroken] = useState(false);
  const showImage = Boolean(userImage) && !broken;

  if (showImage) {
    return (
      <img
        src={userImage!}
        alt=""
        width={32}
        height={32}
        className="account-menu-avatar-img"
        onError={() => setBroken(true)}
      />
    );
  }

  return (
    <span className="account-menu-avatar" aria-hidden>
      {initials}
    </span>
  );
}

function AccountMenuBody({
  displayName,
  meta,
  userImage,
  initials,
  hideLanguage = false,
  onNavigate
}: {
  displayName: string;
  meta?: string | null;
  userImage?: string | null;
  initials: string;
  hideLanguage?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations('Common');
  const tHub = useTranslations('Hub');

  return (
    <>
      <Link
        href="/account/profile"
        role="menuitem"
        className="account-menu-head is-link"
        onClick={onNavigate}
      >
        <AccountAvatar userImage={userImage} initials={initials} />
        <div className="account-menu-head-copy">
          <p className="account-menu-head-name">{displayName}</p>
          {meta ? <p className="account-menu-head-email">{meta}</p> : null}
        </div>
      </Link>

      <div className="account-menu-list">
        <Link href="/account/profile" role="menuitem" className="account-menu-item" onClick={onNavigate}>
          <UserCircleIcon className="account-menu-item-icon" aria-hidden />
          <span>{tHub('navProfile')}</span>
        </Link>
        <Link href="/organizations/new" role="menuitem" className="account-menu-item" onClick={onNavigate}>
          <BuildingOffice2Icon className="account-menu-item-icon" aria-hidden />
          <span>{tHub('navCreateCompany')}</span>
        </Link>
        <Link href="/account/preferences" role="menuitem" className="account-menu-item" onClick={onNavigate}>
          <Cog6ToothIcon className="account-menu-item-icon" aria-hidden />
          <span>{tHub('navSettings')}</span>
        </Link>
        <Link href="/account/password" role="menuitem" className="account-menu-item" onClick={onNavigate}>
          <KeyIcon className="account-menu-item-icon" aria-hidden />
          <span>{tHub('navSecurity')}</span>
        </Link>
      </div>

      {hideLanguage ? null : (
        <div className="account-menu-language">
          <span className="account-menu-language-label">{t('language')}</span>
          <LanguageSwitcher variant="segment" />
        </div>
      )}

      <form action={signOutAction} className="account-menu-footer">
        <button type="submit" role="menuitem" className="account-menu-item account-menu-signout">
          <ArrowRightOnRectangleIcon className="account-menu-item-icon" aria-hidden />
          <span>{t('signOut')}</span>
        </button>
      </form>
    </>
  );
}

export function AccountMenu({
  organizationName,
  userName,
  userEmail,
  userImage,
  variant = 'avatar',
  hideLanguage = false,
  onNavigate
}: {
  organizationName?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  userImage?: string | null;
  /** `avatar` topbar; `rail` sidebar footer; `inline` single mobile menu section (no nested popover). */
  variant?: 'avatar' | 'rail' | 'inline';
  /** When language is already shown outside this menu (e.g. drawer segment). */
  hideLanguage?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations('Common');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = 'blinkera-account-menu-panel';
  const displayName = userName?.trim() || t('account');
  const initials = userInitials(displayName);
  const meta = organizationName?.trim() || userEmail;
  const isRail = variant === 'rail';
  const isInline = variant === 'inline';

  useEffect(() => {
    if (!open || isInline) {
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
  }, [open, isInline]);

  function closeAll() {
    setOpen(false);
    onNavigate?.();
  }

  const body = (
    <AccountMenuBody
      displayName={displayName}
      meta={meta}
      userImage={userImage}
      initials={initials}
      hideLanguage={hideLanguage}
      onNavigate={closeAll}
    />
  );

  if (isInline) {
    return (
      <div className="account-menu is-inline" role="menu" aria-label={displayName}>
        {body}
      </div>
    );
  }

  return (
    <div className={`account-menu${isRail ? ' is-rail' : ''}`} ref={rootRef}>
      <button
        type="button"
        className={isRail ? 'account-menu-trigger is-rail' : 'account-menu-trigger is-avatar-only'}
        aria-label={displayName}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <AccountAvatar userImage={userImage} initials={initials} />
        {isRail ? (
          <>
            <span className="account-menu-rail-copy">
              <span className="account-menu-rail-name">{displayName}</span>
              {meta ? <span className="account-menu-rail-meta">{meta}</span> : null}
            </span>
            <ChevronUpIcon className={`account-menu-rail-chevron${open ? ' is-open' : ''}`} aria-hidden />
          </>
        ) : null}
      </button>
      {open ? (
        <div
          id={menuId}
          className={`account-menu-panel${isRail ? ' is-rail' : ''}`}
          role="menu"
        >
          {body}
        </div>
      ) : null}
    </div>
  );
}
