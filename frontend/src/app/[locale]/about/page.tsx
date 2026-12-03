import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function AboutPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  const pillars = [
    { title: t('aboutPillar1Title'), body: t('aboutPillar1Body') },
    { title: t('aboutPillar2Title'), body: t('aboutPillar2Body') },
    { title: t('aboutPillar3Title'), body: t('aboutPillar3Body') }
  ];

  return (
    <MarketingShell
      eyebrow={t('aboutEyebrow')}
      title={t('aboutTitle')}
      lede={t('aboutLede')}
      imageSrc="/images/factory.jpg"
      imageAlt={t('aboutImageAlt')}
      actions={
        <>
          <Link href="/join" className="button primary">
            {t('contactJoin')}
          </Link>
          <Link href="/how-it-works" className="button ghost">
            {t('howTitle')}
          </Link>
        </>
      }
    >
      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('aboutStoryTitle')}</h2>
        <div className="marketing-prose">
          <p>{t('aboutBody1')}</p>
          <p>{t('aboutBody2')}</p>
          <p>{t('aboutBody3')}</p>
        </div>
      </section>

      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('aboutPillarsTitle')}</h2>
        <p className="marketing-section-lede">{t('aboutPillarsLede')}</p>
        <div className="marketing-feature-grid">
          {pillars.map((item) => (
            <article key={item.title} className="marketing-feature">
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-section">
        <div className="marketing-split">
          <article className="marketing-split-card">
            <img src="/images/logistics.jpg" alt={t('aboutWorkspaceAlt')} />
            <div className="marketing-split-card-body">
              <h3>{t('aboutWorkspacesTitle')}</h3>
              <p>{t('aboutWorkspacesBody')}</p>
            </div>
          </article>
          <article className="marketing-split-card">
            <img src="/images/engineering.jpg" alt={t('aboutAiAlt')} />
            <div className="marketing-split-card-body">
              <h3>{t('aboutAiTitle')}</h3>
              <p>{t('aboutAiBody')}</p>
            </div>
          </article>
        </div>
        <p className="marketing-note">{t('aboutNote')}</p>
      </section>

      <section className="marketing-cta-band">
        <div>
          <h2>{t('aboutCtaTitle')}</h2>
          <p>{t('aboutCtaLede')}</p>
        </div>
        <div className="marketing-actions">
          <Link href="/for-buyers" className="button primary">
            {t('buyersTitle')}
          </Link>
          <Link href="/for-providers" className="button ghost">
            {t('providersTitle')}
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
