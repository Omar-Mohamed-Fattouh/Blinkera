import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function ContactPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  const channels = [
    {
      title: t('contactChannel1Title'),
      body: t('contactChannel1Body'),
      href: '/support',
      cta: t('contactSupport')
    },
    {
      title: t('contactChannel2Title'),
      body: t('contactChannel2Body'),
      href: '/join',
      cta: t('contactJoin')
    },
    {
      title: t('contactChannel3Title'),
      body: t('contactChannel3Body'),
      href: '/ops',
      cta: t('contactOps')
    }
  ];

  return (
    <MarketingShell
      eyebrow={t('contactEyebrow')}
      title={t('contactTitle')}
      lede={t('contactLede')}
      imageSrc="/images/logistics.jpg"
      imageAlt={t('contactImageAlt')}
      actions={
        <>
          <Link href="/support" className="button primary">
            {t('contactSupport')}
          </Link>
          <Link href="/join" className="button ghost">
            {t('contactJoin')}
          </Link>
        </>
      }
    >
      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('contactChannelsTitle')}</h2>
        <p className="marketing-section-lede">{t('contactChannelsLede')}</p>
        <div className="marketing-feature-grid">
          {channels.map((channel) => (
            <article key={channel.title} className="marketing-feature">
              <h3>{channel.title}</h3>
              <p>{channel.body}</p>
              <div className="marketing-actions">
                <Link href={channel.href} className="button ghost">
                  {channel.cta}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-section">
        <h2 className="marketing-section-title">{t('contactExpectTitle')}</h2>
        <div className="marketing-prose">
          <p>{t('contactBody')}</p>
          <ul>
            <li>{t('contactExpect1')}</li>
            <li>{t('contactExpect2')}</li>
            <li>{t('contactExpect3')}</li>
          </ul>
          <p className="marketing-note">{t('contactNote')}</p>
        </div>
      </section>
    </MarketingShell>
  );
}
