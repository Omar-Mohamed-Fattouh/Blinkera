'use client';

import { useSyncExternalStore } from 'react';
import { usePathname } from '@/i18n/navigation';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { DashNavIcon, type DashNavIconName } from '@/components/dash-nav-icons';

export type DashboardNavLink = {
  type?: 'link';
  href: string;
  label: string;
  exact?: boolean;
  badge?: number;
  icon?: DashNavIconName;
};

export type DashboardNavSection = {
  type: 'section';
  label: string;
};

export type DashboardNavItem = DashboardNavLink | DashboardNavSection;

function isSection(item: DashboardNavItem): item is DashboardNavSection {
  return item.type === 'section';
}

function isActive(pathname: string, item: DashboardNavLink): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Pathname-dependent active UI must wait until after mount.
 * next-intl usePathname can disagree between SSR and the first client paint.
 */
export function DashboardNav({
  items,
  onNavigate
}: {
  items: DashboardNavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const t = useTranslations('Common');
  const activePath = useSyncExternalStore(
    () => () => {},
    () => pathname,
    () => ''
  );

  const activeHref = (() => {
    if (!activePath) return null;
    let best: string | null = null;
    for (const item of items) {
      if (isSection(item)) continue;
      if (!isActive(activePath, item)) continue;
      if (best === null || item.href.length > best.length) best = item.href;
    }
    return best;
  })();

  return (
    <div className="dash-nav-wrap">
      <nav className="dash-nav is-open" aria-label={t('dashboardNav')}>
        {items.map((item, index) => {
          if (isSection(item)) {
            return (
              <p key={`section-${item.label}-${index}`} className="dash-nav-section">
                {item.label}
              </p>
            );
          }

          const active = activeHref !== null && item.href === activeHref;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`dash-nav-link${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate?.()}
            >
              <span className="dash-nav-link-main">
                {item.icon ? <DashNavIcon name={item.icon} /> : null}
                <span>{item.label}</span>
              </span>
              {item.badge && item.badge > 0 ? (
                <span className="dash-nav-badge">{item.badge > 99 ? '99+' : item.badge}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
