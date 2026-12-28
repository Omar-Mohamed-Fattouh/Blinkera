'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { BellIcon, ChatBubbleLeftRightIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useLocale, useTranslations } from 'next-intl';
import { DashboardNav, type DashboardNavItem } from '@/components/DashboardNav';
import { Link } from '@/i18n/navigation';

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
  const ar = useLocale() === 'ar';
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const titleId = useId();
  const panelId = useId();
  const contentId = 'workspace-main';
  const sidebarRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const sync = () => {
      setMobile(media.matches);
      if (!media.matches) setOpen(false);
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    const main = mainRef.current;
    const previousInert = main?.inert ?? false;
    const opener = openRef.current;
    document.body.style.overflow = 'hidden';
    if (main) main.inert = true;
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      const sidebar = sidebarRef.current;
      if (!sidebar) return;
      const target = event.target instanceof Element ? event.target : null;
      // Portaled popovers manage their own keyboard behavior.
      if (target && !sidebar.contains(target) && target.closest('[role="listbox"], [role="menu"], [role="dialog"]')) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !sidebar.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !sidebar.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      if (main) main.inert = previousInert;
      window.removeEventListener('keydown', onKeyDown);
      if (opener && opener.getClientRects().length > 0) opener.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <div className={`dash-root${open ? ' is-nav-open' : ''}`}>
      <a
        className="bk-skip-link"
        href={`#${contentId}`}
        onClick={(event) => {
          const target = document.getElementById(contentId);
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        {ar ? 'انتقل إلى المحتوى الرئيسي' : 'Skip to main content'}
      </a>
      <button
        type="button"
        className={`dash-sidebar-backdrop${open ? ' is-open' : ''}`}
        aria-label={t('closeMenu')}
        aria-hidden="true"
        tabIndex={-1}
        onClick={() => setOpen(false)}
      />

      <aside
        ref={sidebarRef}
        id={panelId}
        className={`dash-sidebar${open ? ' is-open' : ''}`}
        aria-label={t('dashboardNav')}
        inert={mobile && !open ? true : undefined}
        role={mobile && open ? 'dialog' : undefined}
        aria-modal={mobile && open ? true : undefined}
      >
        <div className="dash-brand">
          <div className="dash-brand-row">
            <div id={titleId}>{brand}</div>
            <button
              ref={closeRef}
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

      <div className="dash-main" ref={mainRef}>
        <header className={topbarTools ? 'dash-topbar is-slim' : 'dash-topbar is-slim lg:hidden'}>
          <button
            ref={openRef}
            type="button"
            className="dash-sidebar-open"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={t('menu')}
            onClick={() => setOpen(true)}
          >
            <svg className="dash-sidebar-open-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
              <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
          <div className="dash-topbar-brand lg:hidden min-w-0">{brand}</div>
          {!topbarTools ? (
            <div className="dash-mobile-tools lg:hidden">
              {items.filter((item) => item.type !== 'section').filter((item) => 'href' in item && (item.href === '/messages' || item.href === '/notifications')).map((item) => {
                if (!('href' in item)) return null;
                const Icon = item.href === '/messages' ? ChatBubbleLeftRightIcon : BellIcon;
                return (
                  <Link key={item.href} href={item.href} className="dash-mobile-tool" aria-label={item.badge ? `${item.label} (${item.badge})` : item.label} title={item.label}>
                    <Icon aria-hidden="true" />
                    {item.badge ? <span className="dash-mobile-badge">{item.badge > 99 ? '99+' : item.badge}</span> : null}
                  </Link>
                );
              })}
            </div>
          ) : null}
          {topbarTools}
        </header>
        {children}
      </div>
    </div>
  );
}
