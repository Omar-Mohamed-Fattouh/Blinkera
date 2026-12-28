import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { MarketingShell } from '@/components/MarketingShell';

export const dynamic = 'force-dynamic';

export default async function TermsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  const sections = [
    { title: t('termsSection1Title'), body: t('termsSection1Body') },
    { title: t('termsSection2Title'), body: t('termsSection2Body') },
    { title: t('termsSection3Title'), body: t('termsSection3Body') },
    { title: t('termsSection4Title'), body: t('termsSection4Body') },
    { title: t('termsSection5Title'), body: t('termsSection5Body') }
  ];

  return (
    <MarketingShell
      title={t('termsTitle')}
      lede={t('termsLede')}
      variant="reading"
    >
      <div className="pub-legal-layout">
        <nav className="pub-legal-toc" aria-label={locale === 'ar' ? 'محتويات الصفحة' : 'On this page'}>
          <p className="pub-label">{locale === 'ar' ? 'في هذه الصفحة' : 'On this page'}</p>
          <ol>
            {sections.map((section, index) => (
              <li key={section.title}><a href={`#section-${index + 1}`}>{section.title}</a></li>
            ))}
          </ol>
          <Link href="/privacy" className="pub-link">{t('privacyTitle')}</Link>
        </nav>
        <section className="marketing-legal">
          {sections.map((section, index) => (
            <div key={section.title} id={`section-${index + 1}`} className="grid gap-3">
              <h2>{section.title}</h2>
              <p>{section.body}</p>
            </div>
          ))}
        </section>
      </div>
    </MarketingShell>
  );
}

export const generateMetadata = pageMetadata('/terms');
