'use client';

import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { type AppLocale } from '@/i18n/routing';

function FlagUk({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 60 40"
      width="18"
      height="12"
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

function FlagEg({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 60 40"
      width="18"
      height="12"
      aria-hidden
      focusable="false"
    >
      <rect width="60" height="13.34" y="0" fill="#CE1126" />
      <rect width="60" height="13.34" y="13.33" fill="#fff" />
      <rect width="60" height="13.34" y="26.66" fill="#000" />
      <circle cx="30" cy="20" r="3.2" fill="#C09300" />
    </svg>
  );
}

const LOCALE_OPTIONS: Array<{
  locale: AppLocale;
  short: string;
  Flag: (props: { className?: string }) => React.JSX.Element;
}> = [
  { locale: 'en', short: 'EN', Flag: FlagUk },
  { locale: 'ar', short: 'AR', Flag: FlagEg }
];

export function LanguageSwitcher() {
  const t = useTranslations('Common');
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className="language-switcher" role="group" aria-label={t('language')}>
      {LOCALE_OPTIONS.map((option) => {
        const active = option.locale === locale;
        const label = option.locale === 'ar' ? t('arabic') : t('english');
        const Flag = option.Flag;
        return (
          <button
            key={option.locale}
            type="button"
            className={`language-switcher-option${active ? ' is-active' : ''}`}
            aria-label={label}
            aria-pressed={active}
            title={label}
            disabled={active}
            onClick={() => router.replace(pathname, { locale: option.locale })}
          >
            <Flag className="language-switcher-flag" />
            <span className="language-switcher-code">{option.short}</span>
          </button>
        );
      })}
    </div>
  );
}
