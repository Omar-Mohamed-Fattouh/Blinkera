'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { type AppLocale } from '@/i18n/routing';

function FlagUk({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 60 40"
      width="16"
      height="11"
      aria-hidden
      focusable="false"
    >
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0 L60 40 M60 0 L0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0 L60 40 M60 0 L0 40" stroke="#C8102E" strokeWidth="5" />
      <path d="M30 0 V40 M0 20 H60" stroke="#fff" strokeWidth="12" />
      <path d="M30 0 V40 M0 20 H60" stroke="#C8102E" strokeWidth="7" />
    </svg>
  );
}

function FlagSa({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 60 40"
      width="16"
      height="11"
      aria-hidden
      focusable="false"
    >
      <rect width="60" height="40" fill="#005C2F" />
      <path
        d="M10 14h40M12 18h36M14 22h32"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M44 26l6 4h-12z" fill="#fff" />
      <path d="M46 26v8" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

const LOCALE_OPTIONS: Array<{
  locale: AppLocale;
  short: string;
  Flag: (props: { className?: string }) => React.JSX.Element;
}> = [
  { locale: 'en', short: 'EN', Flag: FlagUk },
  { locale: 'ar', short: 'AR', Flag: FlagSa }
];

export function LanguageSwitcher({
  variant = 'dropdown'
}: {
  /** Compact header control, settings cards, or slim EN/AR segment. */
  variant?: 'dropdown' | 'settings' | 'segment';
}) {
  const t = useTranslations('Common');
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = 'blinkera-language-menu-panel';

  const active = LOCALE_OPTIONS.find((option) => option.locale === locale) ?? LOCALE_OPTIONS[0];
  const ActiveFlag = active.Flag;

  function selectLocale(next: AppLocale) {
    setOpen(false);
    if (next === locale) {
      return;
    }
    router.replace(pathname, { locale: next });
  }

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

  if (variant === 'segment') {
    return (
      <div className="language-segment" role="group" aria-label={t('language')}>
        {LOCALE_OPTIONS.map((option) => {
          const isActive = option.locale === locale;
          const label = option.locale === 'ar' ? t('arabic') : t('english');
          const Flag = option.Flag;
          return (
            <button
              key={option.locale}
              type="button"
              className={`language-segment-option${isActive ? ' is-active' : ''}`}
              aria-pressed={isActive}
              aria-label={label}
              title={label}
              onClick={() => selectLocale(option.locale)}
            >
              <Flag className="language-switcher-flag" />
              <span>{option.short}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'settings') {
    return (
      <div className="language-settings" role="group" aria-label={t('language')}>
        {LOCALE_OPTIONS.map((option) => {
          const isActive = option.locale === locale;
          const label = option.locale === 'ar' ? t('arabic') : t('english');
          const Flag = option.Flag;
          return (
            <button
              key={option.locale}
              type="button"
              className={`language-settings-option${isActive ? ' is-active' : ''}`}
              aria-pressed={isActive}
              disabled={isActive}
              onClick={() => selectLocale(option.locale)}
            >
              <Flag className="language-switcher-flag" />
              <span className="language-settings-copy">
                <span className="language-settings-label">{label}</span>
                <span className="language-settings-code">{option.short}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="language-menu" ref={rootRef}>
      <button
        type="button"
        className="language-menu-trigger"
        aria-label={t('language')}
        aria-expanded={open}
        aria-controls={menuId}
        title={t('language')}
        onClick={() => setOpen((value) => !value)}
      >
        <ActiveFlag className="language-switcher-flag" />
        <span className="language-menu-code">{active.short}</span>
      </button>
      {open ? (
        <div id={menuId} className="language-menu-panel" role="menu">
          {LOCALE_OPTIONS.map((option) => {
            const isActive = option.locale === locale;
            const label = option.locale === 'ar' ? t('arabic') : t('english');
            const Flag = option.Flag;
            return (
              <button
                key={option.locale}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                aria-label={label}
                title={label}
                className={`language-menu-item${isActive ? ' is-active' : ''}`}
                onClick={() => selectLocale(option.locale)}
              >
                <Flag className="language-switcher-flag" />
                <span className="language-menu-code">{option.short}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
