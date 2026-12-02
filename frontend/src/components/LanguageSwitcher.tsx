'use client';

import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { type AppLocale } from '@/i18n/routing';

const localeOptions: Array<{
  locale: AppLocale;
  labelKey: 'english' | 'arabic';
  short: string;
}> = [
  { locale: 'en', labelKey: 'english', short: 'EN' },
  { locale: 'ar', labelKey: 'arabic', short: 'AR' }
];

export function LanguageSwitcher() {
  const t = useTranslations('Common');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className="language-switcher" role="group" aria-label={t('language')}>
      {localeOptions.map((item) => {
        const active = locale === item.locale;
        return (
          <button
            key={item.locale}
            type="button"
            className={`language-switcher-option${active ? ' is-active' : ''}`}
            aria-pressed={active}
            aria-label={t(item.labelKey)}
            title={t(item.labelKey)}
            onClick={() => {
              if (!active) {
                router.replace(pathname, { locale: item.locale });
              }
            }}
          >
            {item.short}
          </button>
        );
      })}
    </div>
  );
}
