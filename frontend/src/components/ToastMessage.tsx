'use client';

import { Children, isValidElement, useEffect, useRef, type ReactNode } from 'react';
import { useLocale } from 'next-intl';
import { toast } from 'sonner';
import { userMessage, type FeedbackKind } from '@/lib/user-message';

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return Children.toArray(node.props.children).map(textOf).join('');
  }
  return '';
}

const recent = new Map<string, number>();

export function showToast(
  message: unknown,
  kind: FeedbackKind,
  locale: string,
  options?: { onDismiss?: () => void; duration?: number }
) {
  const safe = userMessage(message, locale, kind);
  const id = `blinkera-${kind}-${safe}`;
  const now = Date.now();
  const previous = recent.get(id);
  if (previous && now - previous < 800) return;
  recent.set(id, now);
  for (const [key, time] of recent) {
    if (now - time > 10000) recent.delete(key);
  }

  const ar = locale === 'ar';
  const titles: Record<FeedbackKind, string> = ar
    ? { error: 'تعذّر إكمال الطلب', success: 'تم بنجاح', info: 'تنبيه', warning: 'يرجى الانتباه' }
    : { error: 'Something needs your attention', success: 'Done', info: 'Update', warning: 'Please note' };

  // Keep short messages as the main text; give longer ones a clear heading.
  const long = safe.length > 110;
  toast[kind](long ? titles[kind] : safe, {
    id,
    description: long ? safe : undefined,
    duration: options?.duration ?? (kind === 'error' ? 6000 : 4000),
    onDismiss: options?.onDismiss,
    onAutoClose: options?.onDismiss
  });
}

export function ToastMessage({
  children,
  message,
  kind = 'error',
  onDismiss
}: {
  children?: ReactNode;
  message?: unknown;
  kind?: FeedbackKind;
  onDismiss?: () => void;
}) {
  const locale = useLocale();
  const content = message !== undefined ? message : textOf(children);
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (content === null || content === undefined || content === '' || content === false) return;
    showToast(content, kind, locale, {
      onDismiss: () => dismissRef.current?.()
    });
  }, [content, kind, locale]);

  return null;
}
