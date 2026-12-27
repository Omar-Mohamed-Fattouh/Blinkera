'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, LoaderCircle } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { type AppLocale } from '@/i18n/routing';

const LOCALE_OPTIONS: Array<{ locale: AppLocale; label: string }> = [
  { locale: 'en', label: 'English' },
  { locale: 'ar', label: 'العربية' }
];

function GlobeIcon() {
  return (
    <svg className="blink-lang-globe" viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="14.5" />
      <ellipse cx="16" cy="16" rx="7" ry="14.5" />
      <path d="M16 1.5v29M2.5 10.5c8.5 2.5 18.5 2.5 27 0M1.5 16h29M2.5 22c8.5-2.5 18.5-2.5 27 0" />
    </svg>
  );
}

export function LanguageSwitcher({
  variant = 'dropdown',
  tone = 'light'
}: {
  variant?: 'dropdown' | 'settings' | 'segment';
  tone?: 'light' | 'dark';
}) {
  const t = useTranslations('Common');
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);
  const menuId = useId();

  const active = LOCALE_OPTIONS.find((option) => option.locale === locale) ?? LOCALE_OPTIONS[0];

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  function selectLocale(next: AppLocale) {
    close(true);
    if (next === locale) return;
    const href = `${pathname}${window.location.search}${window.location.hash}`;
    startTransition(() => {
      router.replace(href, { locale: next, scroll: false });
    });
  }

  useLayoutEffect(() => {
    if (!open) return;
    function update() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setOpen(false);
        return;
      }
      const width = Math.max(rect.width, 176);
      const height = panelRef.current?.offsetHeight || 104;
      const rtl = document.documentElement.dir === 'rtl';
      const preferredLeft = rtl ? rect.left : rect.right - width;
      const left = Math.min(Math.max(8, preferredLeft), window.innerWidth - width - 8);
      const below = rect.bottom + 8;
      const top = below + height > window.innerHeight - 8 && rect.top - height - 8 >= 8
        ? rect.top - height - 8
        : below;
      setPosition({ top, left, width });
    }
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    if (open && position && focusOnOpen.current) {
      focusOnOpen.current = false;
      const selected = panelRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
      (selected ?? panelRef.current?.querySelector<HTMLButtonElement>('button'))?.focus();
    }
  }, [open, position]);

  function openMenu(focus: boolean) {
    focusOnOpen.current = focus;
    setOpen(true);
  }

  return (
    <div
      className={`blink-lang${tone === 'dark' ? ' is-dark' : ''}${variant === 'segment' ? ' is-nested' : ''}`}
      ref={rootRef}
    >
      <button
        ref={triggerRef}
        type="button"
        className="blink-lang-trigger"
        aria-label={`${t('language')}: ${active.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-busy={pending}
        disabled={pending}
        onClick={(event) => {
          if (open) close();
          else openMenu(event.detail === 0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            openMenu(true);
          }
        }}
      >
        <GlobeIcon />
        <span className="blink-lang-label" lang={active.locale}>{active.label}</span>
        {pending ? (
          <LoaderCircle className="blink-lang-chevron animate-spin" aria-hidden="true" />
        ) : (
          <ChevronDown className={`blink-lang-chevron${open ? ' is-open' : ''}`} aria-hidden="true" />
        )}
      </button>
      {open ? createPortal(
        <div
          ref={panelRef}
          id={menuId}
          data-language-menu=""
          className={`blink-lang-panel${tone === 'dark' ? ' is-dark' : ''}`}
          role="menu"
          aria-label={t('language')}
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
          style={position
            ? { top: position.top, left: position.left, width: position.width }
            : { top: 0, left: 0, visibility: 'hidden' }}
          onKeyDown={(event) => {
            const items = Array.from(panelRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
              event.preventDefault();
              event.stopPropagation();
              const next = event.key === 'Home' ? 0
                : event.key === 'End' ? items.length - 1
                  : event.key === 'ArrowDown' ? (index + 1) % items.length
                    : (index - 1 + items.length) % items.length;
              items[next]?.focus();
            } else if (event.key === 'Tab') {
              setOpen(false);
              triggerRef.current?.focus();
            }
          }}
        >
          {LOCALE_OPTIONS.map((option) => {
            const isActive = option.locale === locale;
            return (
              <button
                key={option.locale}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                lang={option.locale}
                className={`blink-lang-item${isActive ? ' is-active' : ''}`}
                onClick={() => selectLocale(option.locale)}
              >
                <span>{option.label}</span>
                {isActive ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>,
        document.body
      ) : null}
    </div>
  );
}
