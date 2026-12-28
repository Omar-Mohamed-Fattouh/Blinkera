import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { MarketingShell } from '@/components/MarketingShell';

export const dynamic = 'force-dynamic';

export default async function PrivacyPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  const sections = [
    { title: t('privacySection1Title'), body: t('privacySection1Body') },
    { title: t('privacySection2Title'), body: t('privacySection2Body') },
    { title: t('privacySection3Title'), body: t('privacySection3Body') },
    { title: t('privacySection4Title'), body: t('privacySection4Body') },
    { title: t('privacySection5Title'), body: t('privacySection5Body') }
  ];

  return (
    <MarketingShell
      title={t('privacyTitle')}
      lede={t('privacyLede')}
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
          <Link href="/terms" className="pub-link">{t('termsTitle')}</Link>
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

export const generateMetadata = pageMetadata('/privacy');
