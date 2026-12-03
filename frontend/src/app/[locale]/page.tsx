import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { readAiEnvironment } from '@blinkera/ai/config';
import { categoryCatalog } from '@blinkera/domain/categories';
import { readAuthEnvironment } from '@blinkera/config/env';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { Link } from '@/i18n/navigation';
import { categoryLabel } from '@/lib/i18n/marketplace-labels';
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
  const tLabels = await getTranslations('MarketplaceLabels');
  const ai = readAiEnvironment(process.env);
  const analysisActive =
    ai.provider === 'python_nlp'
      ? (ai.nlpConfigured ? t('analysisActiveNlp') : t('analysisActiveNlpMissingUrl'))
      : ai.provider === 'openai'
        ? (ai.openaiConfigured ? t('analysisActiveOpenai') : t('analysisActiveOpenaiMissingKey'))
        : t('analysisActiveDeterministic');

  let signedIn = false;
  if (readAuthEnvironment(process.env).status === 'configured') {
    try {
      signedIn = Boolean(await getAuth().api.getSession({ headers: await headers() }));
    } catch {
      signedIn = false;
    }
  }

  const ideaHref = signedIn ? '/projects/new' : '/join?intent=customer';
  const providerHref = signedIn ? '/organizations/new?kind=provider' : '/join?intent=provider';
  const customerHref = signedIn ? '/projects/new' : '/join?intent=customer';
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
        className="brand-atmosphere relative grid min-h-[min(92vh,900px)] items-center overflow-hidden py-20 md:py-24"
      >
        <div className="relative z-10 mx-auto grid w-[min(1120px,calc(100%-40px))] max-w-[720px] gap-5 pt-10">
          <p className="reveal m-0 font-display text-[clamp(3.4rem,10vw,6.2rem)] font-bold leading-[0.9] tracking-[-0.05em] text-white">
            {tCommon('brand')}
          </p>
          <h1 className="reveal reveal-delay-1 m-0 max-w-[28ch] text-[clamp(1.2rem,2.4vw,1.55rem)] font-normal leading-snug text-white/92">
            {t('headline')}
          </h1>
          <p className="reveal reveal-delay-2 m-0 max-w-[46ch] text-[1.02rem] text-white/70">
            {t('lede')}
          </p>
          <div className="reveal reveal-delay-2 mt-3 flex flex-wrap gap-3">
            <Link href={ideaHref} className="button primary">
              {t('primaryCta')}
            </Link>
            <Link href={providerHref} className="button ghost">
              {t('providersCta')}
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="grid gap-4 md:grid-cols-3">
          <figure className="photo-card">
            <img src="/images/factory.jpg" alt={t('step1Alt')} />
            <figcaption>{t('step1Title')}</figcaption>
          </figure>
          <figure className="photo-card">
            <img src="/images/logistics.jpg" alt={t('step2Alt')} />
            <figcaption>{t('step2Title')}</figcaption>
          </figure>
          <figure className="photo-card">
            <img src="/images/engineering.jpg" alt={t('step3Alt')} />
            <figcaption>{t('step3Title')}</figcaption>
          </figure>
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('valueHeading')}</h2>
        <p className="mb-10 max-w-[54ch] text-muted">{t('valueLede')}</p>
        <div className="grid gap-8 md:grid-cols-3">
          {values.map((item) => (
            <div key={item.title} className="grid gap-2 content-start border-t border-line-strong pt-5">
              <h3 className="m-0 text-[1.12rem] text-ink">{item.title}</h3>
              <p className="m-0 text-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('chooseDoor')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('chooseDoorLede')}</p>
        <div className="split-3">
          <div className="door-card">
            <p className="kicker text-accent-bright">{t('customersTitle')}</p>
            <h3>{t('customersHeading')}</h3>
            <p className="muted">{t('customersBody')}</p>
            <Link href={customerHref} className="button primary">
              {t('customersCta')}
            </Link>
          </div>
          <div className="door-card">
            <p className="kicker text-accent-bright">{t('providersTitle')}</p>
            <h3>{t('providersHeading')}</h3>
            <p className="muted">{t('providersBody')}</p>
            <Link href={providerHref} className="button primary">
              {t('providersCta')}
            </Link>
          </div>
          <div className="door-card">
            <p className="kicker text-accent-bright">{t('staffTitle')}</p>
            <h3>{t('staffHeading')}</h3>
            <p className="muted">{t('staffBody')}</p>
            <Link href="/ops" className="button primary">
              {t('staffCta')}
            </Link>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('howHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('howLede')}</p>
        <div className="grid">
          {steps.map((step, index) => (
            <div
              key={step.title}
              className="grid grid-cols-[48px_1fr] gap-4 border-t border-line-strong py-[22px] last:border-b md:grid-cols-[88px_1fr]"
            >
              <div className="font-display text-[1.35rem] text-accent-bright">
                {String(index + 1).padStart(2, '0')}
              </div>
              <div>
                <h3 className="mb-1.5 text-[1.12rem] text-ink">{step.title}</h3>
                <p className="m-0 max-w-[60ch] text-muted">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('analysisHeading')}</h2>
        <p className="mb-4 max-w-[56ch] text-muted">{analysisActive}</p>
        <p className="mb-4 max-w-[56ch] text-muted">{t('analysisLede')}</p>
        <p className="notice max-w-[56ch]">{t('analysisNote')}</p>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('trustHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('trustLede')}</p>
        <ul className="summary-list max-w-[60ch]">
          <li>{t('trust1')}</li>
          <li>{t('trust2')}</li>
          <li>{t('trust3')}</li>
        </ul>
      </section>

      <section id="categories" className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('categoriesHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('categoriesLede')}</p>
        <div className="flex flex-wrap gap-2.5">
          {categoryCatalog.slice(0, 12).map((category) => (
            <span
              key={category.slug}
              className="rounded-[var(--radius-sm)] border border-line-strong bg-white px-3.5 py-2 text-[0.88rem] text-charcoal"
            >
              {categoryLabel(tLabels, category.slug, category.label)}
            </span>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-8 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('faqHeading')}</h2>
        <div>
          {faqs.map((item) => (
            <div key={item.q} className="faq-item">
              <h3 className="text-ink">{item.q}</h3>
              <p className="text-muted">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2 className="mb-3 text-[clamp(1.65rem,3vw,2.2rem)] text-ink">{t('startHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('startLede')}</p>
        <div className="actions">
          <Link href={ideaHref} className="button primary">
            {t('primaryCta')}
          </Link>
          <Link href="/start" className="button ghost">
            {t('secondaryCta')}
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
