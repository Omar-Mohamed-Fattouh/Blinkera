'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { RotateCcw } from 'lucide-react';
import { showToast } from '@/components/ToastMessage';

export default function LocaleError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ locale: string }>();
  const router = useRouter();
  const locale = params?.locale === 'ar' ? 'ar' : 'en';
  const ar = locale === 'ar';

  useEffect(() => {
    console.error(error);
    showToast(
      ar ? 'تعذّر تحميل هذه الصفحة. يرجى المحاولة مرة أخرى.' : 'This page couldn’t be loaded. Please try again.',
      'error',
      locale
    );
  }, [error, ar, locale]);

  return (
    <main className="mx-auto flex min-h-[70vh] w-[min(640px,calc(100%-2rem))] items-center justify-center py-16">
      <section className="w-full rounded-3xl border border-line bg-white p-8 text-center shadow-[var(--shadow-panel)] sm:p-12">
        <p className="mb-3 text-sm font-bold text-accent">Blinkera</p>
        <h1 className="mb-3 text-2xl font-bold text-ink">
          {ar ? 'حدثت مشكلة أثناء تحميل الصفحة' : 'We couldn’t load this page'}
        </h1>
        <p className="mb-7 leading-relaxed text-muted">
          {ar ? 'يرجى المحاولة مرة أخرى بعد قليل، أو العودة إلى الصفحة الرئيسية.' : 'Please try again in a moment, or return to the home page.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="button primary"
            onClick={() => {
              router.refresh();
              reset();
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {ar ? 'حاول مرة أخرى' : 'Try again'}
          </button>
          <a href={`/${locale}`} className="button ghost">{ar ? 'الصفحة الرئيسية' : 'Go to home page'}</a>
        </div>
      </section>
    </main>
  );
}
