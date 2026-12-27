'use client';

import { useEffect, useRef } from 'react';
import { useLocale } from 'next-intl';
import { showToast } from '@/components/ToastMessage';

/**
 * Turns redirect ?error= / ?notice= flash into Sonner toasts, then strips the query.
 */
export function FlashToasts({
  error,
  notice,
  errorDetail,
  noticeDetail
}: {
  error?: string;
  notice?: string;
  errorDetail?: string;
  noticeDetail?: string;
}) {
  const locale = useLocale();
  const shown = useRef<string | null>(null);

  useEffect(() => {
    if (!error && !notice) {
      shown.current = null;
      return;
    }
    const key = `${error ?? ''}::${notice ?? ''}::${errorDetail ?? ''}::${noticeDetail ?? ''}`;
    if (shown.current === key) return;
    shown.current = key;

    if (error) showToast(errorDetail ? `${error} ${errorDetail}` : error, 'error', locale);
    if (notice) showToast(noticeDetail ? `${notice} ${noticeDetail}` : notice, 'success', locale);

    const url = new URL(window.location.href);
    let changed = false;
    for (const param of ['error', 'notice']) {
      if (url.searchParams.has(param)) {
        url.searchParams.delete(param);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [error, notice, errorDetail, noticeDetail, locale]);

  return null;
}
