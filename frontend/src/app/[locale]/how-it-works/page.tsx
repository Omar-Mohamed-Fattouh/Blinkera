import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function HowItWorksPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  const steps = [
    {
      title: t('howStep1Title'),
      body: t('howStep1Body'),
      image: '/images/factory.jpg',
      alt: t('howStep1Alt')
    },
    {
      title: t('howStep2Title'),
      body: t('howStep2Body'),
      image: '/images/logistics.jpg',
      alt: t('howStep2Alt')
    },
    {
      title: t('howStep3Title'),
      body: t('howStep3Body'),
      image: '/images/engineering.jpg',
      alt: t('howStep3Alt')
    },
    {
      title: t('howStep4Title'),
      body: t('howStep4Body'),
      image: '/images/logistics.jpg',
      alt: t('howStep4Alt')
    }
  ];

  return (
    <MarketingShell
      eyebrow={t('howEyebrow')}
      title={t('howTitle')}
      lede={t('howLede')}
      imageSrc="/images/logistics.jpg"
      imageAlt={t('howImageAlt')}
      actions={
        <>
          <Link href="/join?intent=customer" className="button primary">
            {t('howCtaBuyer')}
          </Link>
          <Link href="/join?intent=provider" className="button ghost">
            {t('howCtaProvider')}
          </Link>
        </>
      }
    >
      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('howModelTitle')}</h2>
        <p className="marketing-section-lede">{t('howModelLede')}</p>
        <div className="marketing-feature-grid">
          <article className="marketing-feature">
            <h3>{t('howModelProjectTitle')}</h3>
            <p>{t('howModelProjectBody')}</p>
          </article>
          <article className="marketing-feature">
            <h3>{t('howModelOpportunityTitle')}</h3>
            <p>{t('howModelOpportunityBody')}</p>
          </article>
          <article className="marketing-feature">
            <h3>{t('howModelProposalTitle')}</h3>
            <p>{t('howModelProposalBody')}</p>
          </article>
        </div>
      </section>

      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('howFlowTitle')}</h2>
        <p className="marketing-section-lede">{t('howFlowLede')}</p>
        <div className="marketing-split">
          {steps.map((step, index) => (
            <article key={step.title} className="marketing-split-card">
              <img src={step.image} alt={step.alt} />
              <div className="marketing-split-card-body">
                <p className="marketing-eyebrow">
                  {t('howStepLabel', { step: String(index + 1).padStart(2, '0') })}
                </p>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('howTrustTitle')}</h2>
        <div className="marketing-prose">
          <ul>
            <li>{t('howTrust1')}</li>
            <li>{t('howTrust2')}</li>
            <li>{t('howTrust3')}</li>
          </ul>
          <p className="marketing-note">{t('howNote')}</p>
        </div>
      </section>

      <section className="marketing-cta-band">
        <div>
          <h2>{t('howCtaTitle')}</h2>
          <p>{t('howCtaLede')}</p>
        </div>
        <div className="marketing-actions">
          <Link href="/join?intent=customer" className="button primary">
            {t('howCtaBuyer')}
          </Link>
          <Link href="/join?intent=provider" className="button ghost">
            {t('howCtaProvider')}
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
