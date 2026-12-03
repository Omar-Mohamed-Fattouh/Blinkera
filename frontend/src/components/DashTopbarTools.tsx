'use client';

import { BellIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { Link } from '@/i18n/navigation';
import { AccountMenu } from '@/components/AccountMenu';

export function DashTopbarTools({
  searchLabel,
  notificationsLabel,
  unreadNotificationCount,
  organizationName,
  userName,
  userEmail,
  userImage
}: {
  searchLabel: string;
  notificationsLabel: string;
  unreadNotificationCount: number;
  organizationName?: string | null;
  userName: string;
  userEmail?: string | null;
  userImage?: string | null;
}) {
  return (
    <div className="dash-topbar-tools">
      <label className="dash-topbar-search">
        <MagnifyingGlassIcon className="dash-topbar-search-icon" aria-hidden />
        <span className="sr-only">{searchLabel}</span>
        <input
          type="search"
          name="dash-search"
          placeholder={searchLabel}
          autoComplete="off"
          readOnly
          tabIndex={-1}
        />
        <kbd className="dash-topbar-search-kbd" aria-hidden>
          ⌘K
        </kbd>
      </label>
      <Link
        href="/notifications"
        className="dash-topbar-icon-btn"
        aria-label={notificationsLabel}
      >
        <BellIcon className="dash-topbar-icon" aria-hidden />
        {unreadNotificationCount > 0 ? (
          <span className="dash-topbar-bell-badge">
            {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
          </span>
        ) : null}
      </Link>
      <AccountMenu
        organizationName={organizationName}
        userName={userName}
        userEmail={userEmail}
        userImage={userImage}
      />
    </div>
  );
}
