import { getTranslations, setRequestLocale } from 'next-intl/server';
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
      eyebrow={t('legalEyebrow')}
      title={t('privacyTitle')}
      lede={t('privacyLede')}
    >
      <section className="marketing-legal">
        {sections.map((section) => (
          <div key={section.title} className="grid gap-2">
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </div>
        ))}
        <p className="marketing-note">{t('privacyNote')}</p>
      </section>
    </MarketingShell>
  );
}
