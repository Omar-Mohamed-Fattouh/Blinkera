'use client';

import { useEffect, useId, useState } from 'react';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import { useTranslations } from 'next-intl';
import { DashboardNav, type DashboardNavItem } from '@/components/DashboardNav';

export function DashboardSidebarChrome({
  brand,
  items,
  topbarTools,
  sidebarFooter,
  children
}: {
  brand: React.ReactNode;
  items: DashboardNavItem[];
  topbarTools?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations('Common');
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const panelId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={`dash-root${open ? ' is-nav-open' : ''}`}>
      <button
        type="button"
        className={`dash-sidebar-backdrop${open ? ' is-open' : ''}`}
        aria-label={t('closeMenu')}
        tabIndex={open ? 0 : -1}
        onClick={() => setOpen(false)}
      />

      <aside
        id={panelId}
        className={`dash-sidebar${open ? ' is-open' : ''}`}
        aria-label={t('dashboardNav')}
        aria-labelledby={titleId}
      >
        <div className="dash-brand">
          <div className="dash-brand-row">
            <div id={titleId}>{brand}</div>
            <button
              type="button"
              className="dash-sidebar-close"
              aria-label={t('closeMenu')}
              onClick={() => setOpen(false)}
            >
              <XMarkIcon className="dash-sidebar-close-icon" aria-hidden />
            </button>
          </div>
        </div>
        <DashboardNav items={items} onNavigate={() => setOpen(false)} />
        {sidebarFooter ? (
          <div className="dash-sidebar-footer">{sidebarFooter}</div>
        ) : null}
      </aside>

      <div className="dash-main">
        <header className={topbarTools ? 'dash-topbar is-slim' : 'dash-topbar is-slim lg:hidden'}>
          <button
            type="button"
            className="dash-sidebar-open"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={t('menu')}
            onClick={() => setOpen(true)}
          >
            <Bars3Icon className="dash-sidebar-open-icon" aria-hidden />
          </button>
          <div className="lg:hidden min-w-0">{brand}</div>
          {topbarTools}
        </header>
        {children}
      </div>
    </div>
  );
}
