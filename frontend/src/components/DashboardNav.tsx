'use client';

import { useEffect, useState } from 'react';
import { usePathname } from '@/i18n/navigation';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';

export type DashboardNavItem = {
  href: string;
  label: string;
  exact?: boolean;
  badge?: number;
  children?: DashboardNavItem[];
};

function isActive(pathname: string, item: DashboardNavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
    return true;
  }
  return Boolean(item.children?.some((child) => isActive(pathname, child)));
}

/**
 * Pathname-dependent active/expanded UI must wait until after mount.
 * next-intl usePathname can disagree between SSR and the first client paint,
 * which previously caused DashboardShell hydration overlays.
 */
export function DashboardNav({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();
  const t = useTranslations('Common');
  const [open, setOpen] = useState(false);
  const [routeReady, setRouteReady] = useState(false);
  const [expandedOverride, setExpandedOverride] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setRouteReady(true);
  }, []);

  const activePath = routeReady ? pathname : '';

  return (
    <div className="dash-nav-wrap">
      <button
        type="button"
        className="dash-nav-toggle button ghost"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? t('closeMenu') : t('menu')}
      </button>

      <nav className={`dash-nav${open ? ' is-open' : ''}`} aria-label={t('dashboardNav')}>
        {items.map((item) => {
          const active = Boolean(activePath) && isActive(activePath, item);
          const hasChildren = Boolean(item.children && item.children.length > 0);
          const routeExpanded =
            Boolean(activePath)
            && (
              item.children?.some((child) => isActive(activePath, child))
              || active
            );
          const groupOpen =
            item.href in expandedOverride
              ? expandedOverride[item.href]!
              : routeExpanded;

          if (!hasChildren) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`dash-nav-link${active ? ' is-active' : ''}`}
                onClick={() => setOpen(false)}
              >
                <span>{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="dash-nav-badge">{item.badge > 99 ? '99+' : item.badge}</span>
                ) : null}
              </Link>
            );
          }

          return (
            <div key={item.href} className={`dash-nav-group${groupOpen ? ' is-open' : ''}`}>
              <button
                type="button"
                className={`dash-nav-link dash-nav-group-toggle${active ? ' is-active' : ''}`}
                aria-expanded={groupOpen}
                onClick={() => {
                  setExpandedOverride((current) => ({
                    ...current,
                    [item.href]: !groupOpen
                  }));
                }}
              >
                <span>{item.label}</span>
                <span className="dash-nav-caret" aria-hidden>{groupOpen ? '▾' : '▸'}</span>
              </button>
              {groupOpen ? (
                <div className="dash-nav-children">
                  {item.children!.map((child) => {
                    const childActive = Boolean(activePath) && isActive(activePath, child);
                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        className={`dash-nav-link dash-nav-child${childActive ? ' is-active' : ''}`}
                        onClick={() => setOpen(false)}
                      >
                        <span>{child.label}</span>
                        {child.badge && child.badge > 0 ? (
                          <span className="dash-nav-badge">{child.badge > 99 ? '99+' : child.badge}</span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
