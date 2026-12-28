'use client';

import { useCallback, useState } from 'react';
import { useReportWebVitals } from 'next/web-vitals';

const tracked = new Set(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']);

export function WebVitals({ locale }: { locale: 'en' | 'ar' }) {
  const [sampled] = useState(() => typeof window !== 'undefined' && Math.random() < 0.1);
  const report = useCallback<Parameters<typeof useReportWebVitals>[0]>((metric) => {
    if (!sampled || !tracked.has(metric.name) || !navigator.sendBeacon) return;
    const segments = window.location.pathname.split('/').filter(Boolean);
    const payload = JSON.stringify({
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      locale,
      area: segments[1] ?? 'home',
      device: window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop'
    });
    navigator.sendBeacon('/api/web-vitals', new Blob([payload], { type: 'application/json' }));
  }, [locale, sampled]);
  useReportWebVitals(report);
  return null;
}
