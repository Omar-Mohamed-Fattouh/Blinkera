import '../globals.css';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Cairo } from 'next/font/google';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { AppToaster } from '@/components/AppToaster';
import { isRtlLocale, routing } from '@/i18n/routing';
import { readSiteOrigin } from '@/lib/site-url';

/** Unified Arabic+Latin face — modern geometric sans matching the product UI target. */
const appFont = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-cairo',
  display: 'swap'
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Meta' });
  const origin = readSiteOrigin();
  const title = t('title');
  const description = t('description');
  const canonicalPath = `/${locale}`;

  return {
    metadataBase: new URL(origin),
    title,
    description,
    alternates: {
      canonical: canonicalPath,
      languages: {
        en: '/en',
        ar: '/ar'
      }
    },
    openGraph: {
      type: 'website',
      locale: locale === 'ar' ? 'ar_EG' : 'en_US',
      url: canonicalPath,
      siteName: title,
      title,
      description
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description
    }
  };
}

export default async function LocaleLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();
  const dir = isRtlLocale(locale) ? 'rtl' : 'ltr';

  return (
    <html
      lang={locale}
      dir={dir}
      className={appFont.variable}
      suppressHydrationWarning
    >
      <body className={`font-sans ${locale === 'ar' ? 'font-arabic' : ''}`} suppressHydrationWarning>
        <NextIntlClientProvider messages={messages}>
          {children}
          <AppToaster dir={dir} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
