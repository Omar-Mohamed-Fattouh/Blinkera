import '../globals.css';
import '../responsive.css';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { Cairo } from 'next/font/google';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { isRtlLocale, routing } from '@/i18n/routing';
import { readSiteOrigin } from '@/lib/site-url';
import { pickClientMessages } from '@/i18n/client-messages';
import { AppToaster } from '@/components/AppToaster';
import { GlobalFlashToasts } from '@/components/GlobalFlashToasts';
import { ButtonBusy } from '@/components/ButtonBusy';
import { MobileExperience } from '@/components/MobileExperience';
import dynamic from 'next/dynamic';

const WebVitals = dynamic(() => import('@/components/WebVitals').then((module) => module.WebVitals));

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
  interactiveWidget: 'resizes-content'
};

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
  const shortTitle = t('shortTitle');
  const description = t('description');
  const ogImageAlt = t('ogImageAlt');
  const canonicalPath = `/${locale}`;
  const ogImage = {
    url: '/og/blinkera-og.jpg',
    width: 1200,
    height: 675,
    alt: ogImageAlt,
    type: 'image/jpeg'
  } as const;

  return {
    metadataBase: new URL(origin),
    title: {
      default: title,
      template: `%s · ${shortTitle}`
    },
    description,
    applicationName: shortTitle,
    authors: [{ name: 'Blinkera' }],
    creator: 'Blinkera',
    publisher: 'Blinkera',
    keywords: [
      'Blinkera',
      'B2B marketplace',
      'provider matching',
      'procurement',
      'business brokerage',
      'Egypt',
      'AI sourcing'
    ],
    category: 'business',
    referrer: 'origin-when-cross-origin',
    formatDetection: {
      email: false,
      address: false,
      telephone: false
    },
    icons: {
      icon: [
        { url: '/icon.png', type: 'image/png' },
        { url: '/brand/blinkera-mark.png', type: 'image/png', sizes: '512x512' }
      ],
      apple: [{ url: '/apple-icon.png', type: 'image/png' }],
      shortcut: ['/icon.png']
    },
    manifest: '/site.webmanifest',
    alternates: {
      canonical: canonicalPath,
      languages: {
        en: '/en',
        ar: '/ar',
        'x-default': '/en'
      }
    },
    openGraph: {
      type: 'website',
      locale: locale === 'ar' ? 'ar_EG' : 'en_US',
      alternateLocale: locale === 'ar' ? ['en_US'] : ['ar_EG'],
      url: canonicalPath,
      siteName: shortTitle,
      title,
      description,
      images: [ogImage]
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage.url]
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1
      }
    },
    other: {
      'og:image:secure_url': `${origin}/og/blinkera-og.jpg`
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
        <NextIntlClientProvider messages={pickClientMessages(messages)}>
          <AppToaster dir={dir} />
          <ButtonBusy />
          <MobileExperience locale={locale} />
          {process.env.BLINKERA_WEB_VITALS === '1' ? <WebVitals locale={locale === 'ar' ? 'ar' : 'en'} /> : null}
          {children}
          <GlobalFlashToasts />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
