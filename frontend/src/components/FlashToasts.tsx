'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

function splitPlainMessage(raw: string): { title: string; description?: string } {
  const trimmed = raw.trim();
  if (trimmed.length <= 72) {
    return { title: trimmed };
  }
  const sentence = trimmed.match(/^(.+?[.!?])(\s|$)/);
  if (sentence?.[1] && sentence[1].length <= 90) {
    const rest = trimmed.slice(sentence[1].length).trim();
    return {
      title: sentence[1],
      description: rest.length > 140 ? `${rest.slice(0, 137)}…` : rest || undefined
    };
  }
  return {
    title: `${trimmed.slice(0, 68)}…`,
    description: trimmed.length > 68 ? trimmed.slice(68, 200).trim() : undefined
  };
}

/**
 * Turns redirect ?error= / ?notice= flash into compact Sonner toasts, then strips the query.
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
  const shown = useRef<string | null>(null);

  useEffect(() => {
    const key = `${error ?? ''}::${notice ?? ''}::${errorDetail ?? ''}::${noticeDetail ?? ''}`;
    if (!error && !notice) {
      return;
    }
    if (shown.current === key) {
      return;
    }
    shown.current = key;

    if (error) {
      const plain = errorDetail ? { title: error, description: errorDetail } : splitPlainMessage(error);
      toast.error(plain.title, {
        description: plain.description,
        duration: 4200
      });
    }
    if (notice) {
      const plain = noticeDetail ? { title: notice, description: noticeDetail } : splitPlainMessage(notice);
      toast.success(plain.title, {
        description: plain.description,
        duration: 3800
      });
    }

    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('error')) {
      url.searchParams.delete('error');
      changed = true;
    }
    if (url.searchParams.has('notice')) {
      url.searchParams.delete('notice');
      changed = true;
    }
    if (changed) {
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', next);
    }
  }, [error, notice, errorDetail, noticeDetail]);

  return null;
}
