import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { categoryCatalog } from '@blinkera/domain/categories';
import { readAuthEnvironment } from '@blinkera/config/env';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { Link } from '@/i18n/navigation';
import { getAuth } from '@/lib/server/auth';

export default async function HomePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Home');
  const tCommon = await getTranslations('Common');

  let signedIn = false;
  if (readAuthEnvironment(process.env).status === 'configured') {
    try {
      signedIn = Boolean(await getAuth().api.getSession({ headers: await headers() }));
    } catch {
      signedIn = false;
    }
  }

  const customerHref = signedIn ? '/projects/new' : '/register';
  const providerHref = signedIn ? '/organizations/new' : '/register';
  const steps = [
    { title: t('step1Title'), body: t('step1Body') },
    { title: t('step2Title'), body: t('step2Body') },
    { title: t('step3Title'), body: t('step3Body') },
    { title: t('step4Title'), body: t('step4Body') }
  ];
  const values = [
    { title: t('value1Title'), body: t('value1Body') },
    { title: t('value2Title'), body: t('value2Body') },
    { title: t('value3Title'), body: t('value3Body') }
  ];
  const faqs = [
    { q: t('faq1Q'), a: t('faq1A') },
    { q: t('faq2Q'), a: t('faq2A') },
    { q: t('faq3Q'), a: t('faq3A') },
    { q: t('faq4Q'), a: t('faq4A') }
  ];

  return (
    <div className="overflow-x-clip">
      <SiteHeader area="marketing" signedIn={signedIn} />

      <section
        aria-label={tCommon('brand')}
        className="relative grid min-h-[min(92vh,900px)] items-end overflow-hidden bg-[linear-gradient(165deg,#071a16_0%,#0f5c4c_42%,#0a0a0a_100%)] pb-16 text-white md:pb-20"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_80%_10%,rgba(255,255,255,0.14),transparent_42%),linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-size-[auto,52px_52px,52px_52px]"
        />
        <div className="relative z-10 mx-auto grid w-[min(1120px,calc(100%-40px))] max-w-[720px] gap-5 pt-28">
          <p className="reveal m-0 font-display text-[clamp(3.25rem,9vw,6rem)] font-bold leading-[0.92] tracking-[-0.05em]">
            {tCommon('brand')}
          </p>
          <h1 className="reveal reveal-delay-1 m-0 max-w-[28ch] text-[clamp(1.2rem,2.4vw,1.55rem)] font-normal leading-snug text-white/92">
            {t('headline')}
          </h1>
          <p className="reveal reveal-delay-2 m-0 max-w-[46ch] text-[1.02rem] text-white/68">
            {t('lede')}
          </p>
          <div className="reveal reveal-delay-2 mt-3 flex flex-wrap gap-3">
            {signedIn ? (
              <>
                <Link href="/projects/new" className="button primary !bg-white !text-ink hover:!bg-paper">
                  {t('primaryCta')}
                </Link>
                <Link href="/account" className="button ghost !border-white/35 !text-white hover:!bg-white/10">
                  {t('openHub')}
                </Link>
              </>
            ) : (
              <>
                <Link href="/register" className="button primary !bg-white !text-ink hover:!bg-paper">
                  {t('primaryCta')}
                </Link>
                <Link href="/register" className="button ghost !border-white/35 !text-white hover:!bg-white/10">
                  {t('secondaryCta')}
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)]">{t('valueHeading')}</h2>
        <p className="mb-10 max-w-[54ch] text-muted">{t('valueLede')}</p>
        <div className="grid gap-8 md:grid-cols-3">
          {values.map((item) => (
            <div key={item.title} className="grid gap-2 content-start border-t border-line pt-5">
              <h3 className="m-0 text-[1.12rem]">{item.title}</h3>
              <p className="m-0 text-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)]">{t('chooseDoor')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('chooseDoorLede')}</p>
        <div className="split-3">
          <div className="door-card">
            <p className="kicker">{t('customersTitle')}</p>
            <h3>{t('customersHeading')}</h3>
            <p className="muted">{t('customersBody')}</p>
            <Link href={customerHref} className="button primary">
              {t('customersCta')}
            </Link>
          </div>
          <div className="door-card">
            <p className="kicker">{t('providersTitle')}</p>
            <h3>{t('providersHeading')}</h3>
            <p className="muted">{t('providersBody')}</p>
            <Link href={providerHref} className="button primary">
              {t('providersCta')}
            </Link>
          </div>
          <div className="door-card">
            <p className="kicker">{t('staffTitle')}</p>
            <h3>{t('staffHeading')}</h3>
            <p className="muted">{t('staffBody')}</p>
            <Link href="/admin" className="button ghost">{t('staffCta')}</Link>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)]">{t('howHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('howLede')}</p>
        <div className="grid">
          {steps.map((step, index) => (
            <div
              key={step.title}
              className="grid grid-cols-[48px_1fr] gap-4 border-t border-line py-[22px] last:border-b md:grid-cols-[88px_1fr]"
            >
              <div className="font-display text-[1.35rem] text-accent">
                {String(index + 1).padStart(2, '0')}
              </div>
              <div>
                <h3 className="mb-1.5 text-[1.12rem]">{step.title}</h3>
                <p className="m-0 max-w-[60ch] text-muted">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)]">{t('analysisHeading')}</h2>
        <p className="mb-4 max-w-[56ch] text-muted">{t('analysisLede')}</p>
        <p className="notice max-w-[56ch]">{t('analysisNote')}</p>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)]">{t('trustHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('trustLede')}</p>
        <ul className="summary-list max-w-[60ch]">
          <li>{t('trust1')}</li>
          <li>{t('trust2')}</li>
          <li>{t('trust3')}</li>
        </ul>
      </section>

      <section id="categories" className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)]">{t('categoriesHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('categoriesLede')}</p>
        <div className="flex flex-wrap gap-2.5">
          {categoryCatalog.slice(0, 12).map((category) => (
            <span
              key={category.slug}
              className="rounded-[var(--radius-sm)] border border-line-strong bg-white px-3.5 py-2 text-[0.88rem]"
            >
              {category.label}
            </span>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-8 text-[clamp(1.65rem,3vw,2.2rem)]">{t('faqHeading')}</h2>
        <div>
          {faqs.map((item) => (
            <div key={item.q} className="faq-item">
              <h3>{item.q}</h3>
              <p>{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)]">{t('startHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('startLede')}</p>
        <div className="actions">
          <Link href={signedIn ? '/projects/new' : '/register'} className="button primary">
            {signedIn ? t('primaryCta') : tCommon('createAccount')}
          </Link>
          {signedIn ? (
            <Link href="/account" className="button ghost">{t('goHub')}</Link>
          ) : (
            <Link href="/login" className="button ghost">{tCommon('signIn')}</Link>
          )}
        </div>
      </section>

      <SiteFooter area="marketing" />
    </div>
  );
}
