'use client';

import { useEffect, useMemo, useState } from 'react';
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

export function DashboardNav({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();
  const t = useTranslations('Common');
  const [open, setOpen] = useState(false);
  // String keys (not Set) keep SSR/client state serializable and avoid hydration drift.
  const [expanded, setExpanded] = useState<string[]>([]);
  const initiallyExpanded = useMemo(() => {
    const keys: string[] = [];
    for (const item of items) {
      if (item.children?.some((child) => isActive(pathname, child))) {
        keys.push(item.href);
      }
    }
    return keys;
  }, [items, pathname]);

  useEffect(() => {
    setExpanded((current) => {
      const next = new Set(current);
      for (const key of initiallyExpanded) {
        next.add(key);
      }
      return Array.from(next);
    });
  }, [initiallyExpanded]);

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

      <nav className={`dash-nav${open ? ' is-open' : ''}`} aria-label="Dashboard">
        {items.map((item) => {
          const active = isActive(pathname, item);
          const hasChildren = Boolean(item.children && item.children.length > 0);
          const groupOpen = expanded.includes(item.href) || active;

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
                  setExpanded((current) => {
                    if (current.includes(item.href)) {
                      return current.filter((key) => key !== item.href);
                    }
                    return [...current, item.href];
                  });
                }}
              >
                <span>{item.label}</span>
                <span className="dash-nav-caret" aria-hidden>{groupOpen ? '▾' : '▸'}</span>
              </button>
              {groupOpen ? (
                <div className="dash-nav-children">
                  {item.children!.map((child) => {
                    const childActive = isActive(pathname, child);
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
