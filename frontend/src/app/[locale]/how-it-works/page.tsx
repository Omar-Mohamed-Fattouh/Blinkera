import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PublicProductPreview } from '@/components/PublicProductPreview';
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
      body: t('howStep1Body')
    },
    {
      title: t('howStep2Title'),
      body: t('howStep2Body')
    },
    {
      title: t('howStep3Title'),
      body: t('howStep3Body')
    },
    {
      title: t('howStep4Title'),
      body: t('howStep4Body')
    }
  ];

  return (
    <MarketingShell
      title={t('howTitle')}
      lede={t('howLede')}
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
      <h2 className="sr-only">{locale === 'ar' ? 'معاينة بلينكيرا' : 'Blinkera preview'}</h2>
      <PublicProductPreview locale={locale} />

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
        <div className="marketing-steps">
          {steps.map((step, index) => (
            <article key={step.title} className="marketing-step">
              <div className="marketing-step-index">{index + 1}</div>
              <div>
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

export const generateMetadata = pageMetadata('/how-it-works');
