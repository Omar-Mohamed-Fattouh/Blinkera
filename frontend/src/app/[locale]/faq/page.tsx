import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function FaqPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  const items = [
    { q: t('faq1Q'), a: t('faq1A') },
    { q: t('faq2Q'), a: t('faq2A') },
    { q: t('faq3Q'), a: t('faq3A') },
    { q: t('faq4Q'), a: t('faq4A') },
    { q: t('faq5Q'), a: t('faq5A') },
    { q: t('faq6Q'), a: t('faq6A') },
    { q: t('faq7Q'), a: t('faq7A') },
    { q: t('faq8Q'), a: t('faq8A') }
  ];

  return (
    <MarketingShell
      eyebrow={t('faqEyebrow')}
      title={t('faqTitle')}
      lede={t('faqLede')}
      imageSrc="/images/engineering.jpg"
      imageAlt={t('faqImageAlt')}
      actions={
        <>
          <Link href="/contact" className="button primary">
            {t('contactTitle')}
          </Link>
          <Link href="/how-it-works" className="button ghost">
            {t('howTitle')}
          </Link>
        </>
      }
    >
      <section className="marketing-section">
        <div className="marketing-faq-list">
          {items.map((item) => (
            <article key={item.q} className="marketing-faq-item">
              <h2>{item.q}</h2>
              <p>{item.a}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-cta-band">
        <div>
          <h2>{t('faqCtaTitle')}</h2>
          <p>{t('faqCtaLede')}</p>
        </div>
        <div className="marketing-actions">
          <Link href="/join" className="button primary">
            {t('contactJoin')}
          </Link>
          <Link href="/support" className="button ghost">
            {t('contactSupport')}
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
