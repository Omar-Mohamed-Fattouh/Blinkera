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

  const steps = [
    { title: t('step1Title'), body: t('step1Body') },
    { title: t('step2Title'), body: t('step2Body') },
    { title: t('step3Title'), body: t('step3Body') },
    { title: t('step4Title'), body: t('step4Body') }
  ];

  return (
    <div className="overflow-x-clip">
      <SiteHeader area="marketing" signedIn={signedIn} />

      <section
        aria-label={tCommon('brand')}
        className="relative grid min-h-[min(88vh,820px)] items-end bg-[linear-gradient(180deg,rgba(10,10,10,0.08),rgba(10,10,10,0.72)),radial-gradient(circle_at_70%_20%,rgba(255,255,255,0.18),transparent_45%),linear-gradient(135deg,#141414_0%,#2c2c2c_48%,#0d0d0d_100%)] pb-20 text-white"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[length:48px_48px] [mask-image:linear-gradient(180deg,rgba(0,0,0,0.55),transparent_85%)]"
        />
        <div className="relative z-10 mx-auto grid w-[min(1120px,calc(100%-40px))] max-w-[720px] gap-6 pt-24">
          <p className="m-0 font-display text-[clamp(3rem,8vw,5.5rem)] font-bold leading-[0.95] tracking-[-0.05em]">
            {tCommon('brand')}
          </p>
          <h1 className="m-0 max-w-[34ch] text-[clamp(1.15rem,2.2vw,1.45rem)] font-normal tracking-normal text-white/90">
            {t('headline')}
          </h1>
          <p className="m-0 max-w-[48ch] text-white/70">{t('lede')}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            {signedIn ? (
              <Link href="/account" className="button primary !bg-white !text-ink hover:!bg-paper">
                {t('openHub')}
              </Link>
            ) : (
              <>
                <Link href="/register" className="button primary !bg-white !text-ink hover:!bg-paper">
                  {tCommon('createAccount')}
                </Link>
                <Link href="/login" className="button ghost !border-white/35 !text-white hover:!bg-white/10">
                  {tCommon('signIn')}
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto w-[min(1120px,calc(100%-40px))] border-b border-line py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">{t('chooseDoor')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('chooseDoorLede')}</p>
        <div className="split-3">
          <div className="door-card">
            <p className="kicker">{t('customersTitle')}</p>
            <h3>{t('customersHeading')}</h3>
            <p className="muted">{t('customersBody')}</p>
            <Link href={signedIn ? '/account' : '/register'} className="button primary">
              {t('customersCta')}
            </Link>
          </div>
          <div className="door-card">
            <p className="kicker">{t('providersTitle')}</p>
            <h3>{t('providersHeading')}</h3>
            <p className="muted">{t('providersBody')}</p>
            <Link href={signedIn ? '/account' : '/register'} className="button primary">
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

      <section id="how-it-works" className="mx-auto w-[min(1120px,calc(100%-40px))] border-b border-line py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">{t('howHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('howLede')}</p>
        <div className="grid">
          {steps.map((step, index) => (
            <div
              key={step.title}
              className="grid grid-cols-[48px_1fr] gap-4 border-t border-line py-[22px] last:border-b md:grid-cols-[88px_1fr]"
            >
              <div className="font-display text-[1.4rem] text-muted-soft">
                {String(index + 1).padStart(2, '0')}
              </div>
              <div>
                <h3 className="mb-1.5 text-[1.15rem]">{step.title}</h3>
                <p className="m-0 max-w-[60ch] text-muted">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="categories" className="mx-auto w-[min(1120px,calc(100%-40px))] border-b border-line py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">{t('categoriesHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('categoriesLede')}</p>
        <div className="flex flex-wrap gap-2.5">
          {categoryCatalog.slice(0, 12).map((category) => (
            <span
              key={category.slug}
              className="rounded-full border border-line-strong bg-white px-3.5 py-2 text-[0.88rem]"
            >
              {locale === 'ar' ? category.label : category.label}
            </span>
          ))}
        </div>
      </section>

      <section className="mx-auto w-[min(1120px,calc(100%-40px))] py-20">
        <h2 className="mb-3 text-[clamp(1.7rem,3vw,2.3rem)]">{t('startHeading')}</h2>
        <p className="mb-8 max-w-[52ch] text-muted">{t('startLede')}</p>
        <div className="actions">
          <Link href={signedIn ? '/account' : '/register'} className="button primary">
            {signedIn ? t('goHub') : tCommon('createAccount')}
          </Link>
          {!signedIn ? (
            <Link href="/login" className="button ghost">{tCommon('signIn')}</Link>
          ) : null}
        </div>
      </section>

      <SiteFooter area="marketing" />
    </div>
  );
}
