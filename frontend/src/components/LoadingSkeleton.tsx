'use client';

import { useId } from 'react';
import { useLocale } from 'next-intl';

const bagPath =
  'M43 35c-5 9-22 20-24 39-2 20 14 29 41 29s43-9 41-29c-2-19-19-30-24-39H43Z';

export function LoadingSkeleton({
  label,
  variant = 'list'
}: {
  label?: string;
  variant?: 'list' | 'page' | 'compact';
  /** Retained for callers of the previous loading component. */
  rows?: number;
}) {
  const locale = useLocale();
  const clipId = `bk-bag-${useId().replace(/:/g, '')}`;
  const text = label ?? (locale === 'ar' ? 'جارٍ تحميل المحتوى…' : 'Loading content…');

  return (
    <div className={`bk-loading bk-loading-${variant}`} role="status" aria-live="polite">
      {variant === 'page' ? <div className="bk-nav-progress" aria-hidden="true" /> : null}
      <svg className="bk-loading-bag" viewBox="0 0 120 112" fill="none" aria-hidden="true" focusable="false">
        <defs>
          <clipPath id={clipId}>
            <path d={bagPath} />
          </clipPath>
        </defs>
        <path
          d="M39 12c13 4 29 4 42 0-2 9-5 14-8 19H47c-3-5-6-10-8-19Z"
          fill="#edf5ef"
          stroke="#18442e"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d={bagPath} fill="#f8fbf8" />
        <g clipPath={`url(#${clipId})`}>
          <g className="bk-loading-fill">
            <path
              className="bk-loading-wave"
              d="M-60 8c10-6 20-6 30 0s20 6 30 0 10-6 30 0 20 6 30 0 10-6 30 0 20 6 30 0 10-6 30 0 20 6 30 0V130H-60Z"
              fill="#18734e"
            />
          </g>
        </g>
        <path d={bagPath} stroke="#18442e" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M41 33h38" stroke="#18442e" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M68 58c-2-3-5-4-8-4-5 0-8 2.5-8 6 0 8 17 4 17 13 0 4-4 7-9 7-4 0-7-1.5-9-4M60 49v36"
          stroke="#fff"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="bk-loading-symbol"
        />
      </svg>
      <div className="bk-loading-label">{text}</div>
    </div>
  );
}
