import { pageMetadata } from '@/lib/seo';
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
      title: locale === 'ar' ? 'لدي سؤال قبل البدء' : 'I have a question before starting',
      body: locale === 'ar'
        ? 'اطّلع على إجابات الأسئلة الشائعة حول إنشاء الحساب والعمل مع الموردين والرسوم.'
        : 'Find answers to common questions about creating an account, working with suppliers, and fees.',
      href: '/faq',
      cta: t('faqTitle')
    }
  ];

  return (
    <MarketingShell
      title={t('contactTitle')}
      lede={t('contactLede')}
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
        <div className="pub-contact-list">
          {channels.map((channel) => (
            <div key={channel.title} className="pub-contact-row">
              <div>
                <h3>{channel.title}</h3>
                <p>{channel.body}</p>
              </div>
              <Link href={channel.href} className="button ghost">{channel.cta}</Link>
            </div>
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

export const generateMetadata = pageMetadata('/contact');
