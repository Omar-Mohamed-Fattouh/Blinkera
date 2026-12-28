import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';
import { readProviderEntry } from '@/lib/server/provider-entry';

export const dynamic = 'force-dynamic';

export default async function ForProvidersPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');
  const providerEntry = await readProviderEntry();
  const providerHref = providerEntry?.href ?? '/join?intent=provider';
  const providerCta = providerEntry
    ? providerEntry.exists
      ? (locale === 'ar' ? 'فتح مساحة عمل المورد' : 'Open provider workspace')
      : (locale === 'ar' ? 'التسجيل كمورد' : 'Register as a provider')
    : t('providersCta');

  const features = [
    { title: t('providersFeature1Title'), body: t('providersFeature1Body') },
    { title: t('providersFeature2Title'), body: t('providersFeature2Body') },
    { title: t('providersFeature3Title'), body: t('providersFeature3Body') }
  ];
  const steps = [
    { title: t('providersStep1Title'), body: t('providersStep1Body') },
    { title: t('providersStep2Title'), body: t('providersStep2Body') },
    { title: t('providersStep3Title'), body: t('providersStep3Body') },
    { title: t('providersStep4Title'), body: t('providersStep4Body') }
  ];

  return (
    <MarketingShell
      title={t('providersTitle')}
      lede={t('providersLede')}
      actions={
        <>
          <Link href={providerHref} className="button primary">
            {providerCta}
          </Link>
          <Link href="/how-it-works" className="button ghost">
            {t('howTitle')}
          </Link>
        </>
      }
    >
      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('providersWhyTitle')}</h2>
        <p className="marketing-section-lede">{t('providersWhyLede')}</p>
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
        <h2 className="marketing-section-title">{t('providersJourneyTitle')}</h2>
        <p className="marketing-section-lede">{t('providersJourneyLede')}</p>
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
        <h2 className="marketing-section-title">{t('providersFitTitle')}</h2>
        <div className="marketing-prose">
          <ul>
            <li>{t('providersPoint1')}</li>
            <li>{t('providersPoint2')}</li>
            <li>{t('providersPoint3')}</li>
            <li>{t('providersPoint4')}</li>
          </ul>
          <p className="marketing-note">{t('providersNote')}</p>
        </div>
      </section>

      <section className="marketing-cta-band">
        <div>
          <h2>{t('providersCtaTitle')}</h2>
          <p>{t('providersCtaLede')}</p>
        </div>
        <div className="marketing-actions">
          <Link href={providerHref} className="button primary">
            {providerCta}
          </Link>
          <Link href="/providers" className="button ghost">
            {t('providersDirectoryCta')}
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}

export const generateMetadata = pageMetadata('/for-providers');
