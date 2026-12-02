'use client';

import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { type AppLocale } from '@/i18n/routing';

export function LanguageSwitcher() {
  const t = useTranslations('Common');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  const nextLocale: AppLocale = locale === 'ar' ? 'en' : 'ar';
  const label = nextLocale === 'ar' ? t('arabic') : t('english');

  return (
    <button
      type="button"
      className="language-switcher"
      aria-label={`${t('language')}: ${label}`}
      title={label}
      onClick={() => router.replace(pathname, { locale: nextLocale })}
    >
      {label}
    </button>
  );
}
