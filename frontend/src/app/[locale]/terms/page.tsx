import { getTranslations, setRequestLocale } from 'next-intl/server';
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
      eyebrow={t('legalEyebrow')}
      title={t('termsTitle')}
      lede={t('termsLede')}
    >
      <section className="marketing-legal">
        {sections.map((section) => (
          <div key={section.title} className="grid gap-2">
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </div>
        ))}
        <p className="marketing-note">{t('termsNote')}</p>
      </section>
    </MarketingShell>
  );
}
