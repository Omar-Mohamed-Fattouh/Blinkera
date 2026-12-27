'use client';

import { Suspense, useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { showToast } from '@/components/ToastMessage';
import { genericFeedback } from '@/lib/user-message';

function Listener() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const t = useTranslations('Flash');
  const error = searchParams.get('error');
  const notice = searchParams.get('notice');

  useEffect(() => {
    if (!error && !notice) return;
    // Page-level FormMessage handles its own flash messages first.
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      const currentError = url.searchParams.get('error');
      const currentNotice = url.searchParams.get('notice');
      if (!currentError && !currentNotice) return;

      const resolve = (raw: string, kind: 'error' | 'success') => {
        if (!raw.startsWith('flash.')) return raw;
        const key = raw.slice(6);
        if (!t.has(key)) return genericFeedback(locale, kind);
        try {
          return t(key);
        } catch {
          return genericFeedback(locale, kind);
        }
      };

      if (currentError) showToast(resolve(currentError, 'error'), 'error', locale);
      if (currentNotice) showToast(resolve(currentNotice, 'success'), 'success', locale);
      url.searchParams.delete('error');
      url.searchParams.delete('notice');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [pathname, error, notice, locale, t]);

  return null;
}

export function GlobalFlashToasts() {
  return (
    <Suspense fallback={null}>
      <Listener />
    </Suspense>
  );
}
