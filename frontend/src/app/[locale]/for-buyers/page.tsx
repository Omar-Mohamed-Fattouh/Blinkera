import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function ForBuyersPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  const features = [
    { title: t('buyersFeature1Title'), body: t('buyersFeature1Body') },
    { title: t('buyersFeature2Title'), body: t('buyersFeature2Body') },
    { title: t('buyersFeature3Title'), body: t('buyersFeature3Body') }
  ];
  const steps = [
    { title: t('buyersStep1Title'), body: t('buyersStep1Body') },
    { title: t('buyersStep2Title'), body: t('buyersStep2Body') },
    { title: t('buyersStep3Title'), body: t('buyersStep3Body') },
    { title: t('buyersStep4Title'), body: t('buyersStep4Body') }
  ];

  return (
    <MarketingShell
      eyebrow={t('buyersEyebrow')}
      title={t('buyersTitle')}
      lede={t('buyersLede')}
      imageSrc="/images/factory.jpg"
      imageAlt={t('buyersImageAlt')}
      actions={
        <>
          <Link href="/join?intent=customer" className="button primary">
            {t('buyersCta')}
          </Link>
          <Link href="/how-it-works" className="button ghost">
            {t('howTitle')}
          </Link>
        </>
      }
    >
      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('buyersWhyTitle')}</h2>
        <p className="marketing-section-lede">{t('buyersWhyLede')}</p>
        <div className="marketing-feature-grid">
          {features.map((item) => (
            <article key={item.title} className="marketing-feature">
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('buyersJourneyTitle')}</h2>
        <p className="marketing-section-lede">{t('buyersJourneyLede')}</p>
        <div className="marketing-steps">
          {steps.map((step, index) => (
            <article key={step.title} className="marketing-step">
              <div className="marketing-step-index">{String(index + 1).padStart(2, '0')}</div>
              <div>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('buyersFitTitle')}</h2>
        <div className="marketing-prose">
          <ul>
            <li>{t('buyersPoint1')}</li>
            <li>{t('buyersPoint2')}</li>
            <li>{t('buyersPoint3')}</li>
            <li>{t('buyersPoint4')}</li>
          </ul>
          <p className="marketing-note">{t('buyersNote')}</p>
        </div>
      </section>

      <section className="marketing-cta-band">
        <div>
          <h2>{t('buyersCtaTitle')}</h2>
          <p>{t('buyersCtaLede')}</p>
        </div>
        <div className="marketing-actions">
          <Link href="/join?intent=customer" className="button primary">
            {t('buyersCta')}
          </Link>
          <Link href="/faq" className="button ghost">
            {t('faqTitle')}
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
