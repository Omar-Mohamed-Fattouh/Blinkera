import { getLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export default async function LocaleNotFound() {
  const locale = await getLocale();
  const ar = locale === 'ar';
  return (
    <main className="mx-auto flex min-h-[70vh] w-[min(640px,calc(100%-2rem))] items-center justify-center py-16">
      <section className="w-full rounded-3xl border border-line bg-white p-8 text-center sm:p-12">
        <p className="mb-3 text-sm font-bold text-accent">Blinkera · 404</p>
        <h1 className="mb-3 text-2xl font-bold text-ink">
          {ar ? 'الصفحة غير موجودة' : 'Page not found'}
        </h1>
        <p className="mb-7 leading-relaxed text-muted">
          {ar
            ? 'قد يكون الرابط غير صحيح أو أن الصفحة لم تعد متاحة.'
            : 'The link may be incorrect, or this page may no longer be available.'}
        </p>
        <Link href="/" className="button primary">
          {ar ? 'الصفحة الرئيسية' : 'Go to home page'}
        </Link>
      </section>
    </main>
  );
}
