'use client';

import { useLocale } from 'next-intl';

export function LoadingSkeleton({
  label,
  variant = 'list',
  rows = 3
}: {
  label?: string;
  variant?: 'list' | 'page' | 'compact';
  rows?: number;
}) {
  const locale = useLocale();
  const text = label ?? (locale === 'ar' ? 'جارٍ تحميل المحتوى…' : 'Loading content…');

  return (
    <div className={`bk-loading bk-loading-${variant}`} role="status" aria-live="polite" aria-busy="true">
      <div className="bk-loading-label">
        <span className="bk-spinner" aria-hidden="true" />
        <span>{text}</span>
      </div>
      <div className="bk-loading-body" aria-hidden="true">
        {variant === 'page' ? (
          <>
            <div className="bk-loading-heading">
              <span className="bk-shimmer bk-shimmer-title" />
              <span className="bk-shimmer bk-shimmer-subtitle" />
            </div>
            <div className="bk-loading-metrics">
              {[0, 1, 2, 3].map((i) => (
                <div className="bk-loading-metric" key={i}>
                  <span className="bk-shimmer bk-shimmer-subtitle" />
                  <span className="bk-shimmer bk-shimmer-value" />
                </div>
              ))}
            </div>
          </>
        ) : null}
        {Array.from({ length: variant === 'compact' ? 1 : rows }, (_, i) => (
          <div className="bk-loading-row" key={i}>
            <span className="bk-shimmer bk-shimmer-avatar" />
            <div className="bk-loading-lines">
              <span className="bk-shimmer" style={{ width: i % 2 === 0 ? '62%' : '48%' }} />
              <span className="bk-shimmer" style={{ width: i % 2 === 0 ? '92%' : '80%' }} />
              <span className="bk-shimmer" style={{ width: '34%' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
