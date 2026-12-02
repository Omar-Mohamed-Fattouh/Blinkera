'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { type AppLocale } from '@/i18n/routing';

const localeOptions: Array<{
  locale: AppLocale;
  labelKey: 'english' | 'arabic';
  short: string;
  flagSrc: string;
  flagAlt: string;
}> = [
  {
    locale: 'en',
    labelKey: 'english',
    short: 'EN',
    flagSrc: 'https://flagcdn.com/w80/us.png',
    flagAlt: 'United States'
  },
  {
    locale: 'ar',
    labelKey: 'arabic',
    short: 'AR',
    flagSrc: 'https://flagcdn.com/w80/sa.png',
    flagAlt: 'Saudi Arabia'
  }
];

function FlagImage({ src, alt }: { src: string; alt: string }) {
  return (
    // External CDN flags stay crisp at small sizes; decorative next to visible language text.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className="language-flag-img" width={80} height={53} loading="lazy" />
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`language-switcher-chevron${open ? ' is-open' : ''}`}
      viewBox="0 0 12 12"
      width="10"
      height="10"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 4.5 6 7.5 9 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LanguageSwitcher() {
  const t = useTranslations('Common');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const current = localeOptions.find((item) => item.locale === locale) ?? localeOptions[0];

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
    <div className={`language-switcher${open ? ' is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="language-switcher-trigger"
        aria-label={t('language')}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={menuId}
        title={t(current.labelKey)}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="language-flag-chip">
          <FlagImage src={current.flagSrc} alt="" />
        </span>
        <span className="language-switcher-code">{current.short}</span>
        <Chevron open={open} />
      </button>

      {open ? (
        <div id={menuId} className="language-switcher-menu" role="listbox" aria-label={t('language')}>
          {localeOptions.map((item) => {
            const active = locale === item.locale;
            return (
              <button
                key={item.locale}
                type="button"
                role="option"
                aria-selected={active}
                className={`language-switcher-option${active ? ' is-active' : ''}`}
                onClick={() => {
                  setOpen(false);
                  if (!active) {
                    router.replace(pathname, { locale: item.locale });
                  }
                }}
              >
                <span className="language-flag-chip">
                  <FlagImage src={item.flagSrc} alt={item.flagAlt} />
                </span>
                <span className="language-switcher-option-label">{t(item.labelKey)}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
