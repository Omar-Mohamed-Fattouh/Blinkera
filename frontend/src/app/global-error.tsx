'use client';

import { useEffect } from 'react';
import './globals.css';
import { AppToaster } from '@/components/AppToaster';
import { showToast } from '@/components/ToastMessage';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
    const ar = window.location.pathname.startsWith('/ar');
    showToast(
      ar ? 'حدثت مشكلة. يرجى المحاولة مرة أخرى.' : 'Something went wrong. Please try again.',
      'error',
      ar ? 'ar' : 'en'
    );
  }, [error]);

  return (
    <html lang="en">
      <body>
        <AppToaster dir="ltr" />
        <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
          <h1 className="text-2xl font-bold">Blinkera is temporarily unavailable</h1>
          <p className="text-muted">Please try again in a moment.</p>
          <p dir="rtl" lang="ar" className="text-muted">Blinkera غير متاحة مؤقتًا. يرجى المحاولة مرة أخرى بعد قليل.</p>
          <button type="button" className="button primary" onClick={() => reset()}>Try again / حاول مرة أخرى</button>
        </main>
      </body>
    </html>
  );
}
