import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ChevronDown } from 'lucide-react';
import { categoryCatalog } from '@blinkera/domain/categories';
import { readAuthEnvironment } from '@blinkera/config/env';
import { PublicProductPreview } from '@/components/PublicProductPreview';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { Link } from '@/i18n/navigation';
import { categoryLabel } from '@/lib/i18n/marketplace-labels';
import { readRequestSession } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import { readSiteOrigin } from '@/lib/site-url';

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
  const ar = locale === 'ar';
  const l = (en: string, arabic: string) => (ar ? arabic : en);

  let signedIn = false;
  if (readAuthEnvironment(process.env).status === 'configured') {
    try {
      signedIn = Boolean(await readRequestSession());
    } catch (error) {
      logServerError('home.session_unavailable', 'home', error);
      signedIn = false;
    }
  }

  const ideaHref = signedIn ? '/projects/new' : '/join?intent=customer';
  const providerHref = signedIn ? '/organizations/new?kind=provider' : '/join?intent=provider';

  const processRows = [
    [
      l('Prepare your project', 'جهّز مشروعك'),
      l('Describe your needs, budget, and timing, or begin with the guided questions.', 'وضّح احتياجاتك وميزانيتك والوقت المناسب، أو ابدأ بالأسئلة الإرشادية.'),
      l('Keeps your draft private while you organize the requirements.', 'يحافظ على خصوصية مسودتك أثناء تنظيم المتطلبات.')
    ],
    [
      l('Review the requirements', 'راجع المتطلبات'),
      l('Check the details and approve the project analysis.', 'راجع التفاصيل ووافق على تحليل المشروع.'),
      l('Reviews the brief and sends it to suitable suppliers.', 'يراجع ملخص المشروع ويرسله إلى الموردين المناسبين.')
    ],
    [
      l('Compare offers', 'قارن العروض'),
      l('Read the prices, delivery times, and terms, and ask questions.', 'اطّلع على الأسعار ومواعيد التسليم والشروط، واطرح أسئلتك.'),
      l('Reviews the shortlist and recommendations.', 'يراجع القائمة المختصرة والتوصيات.')
    ],
    [
      l('Make your decision', 'اتخذ قرارك'),
      l('Choose a supplier and review the agreement.', 'اختر المورد وراجع الاتفاقية.'),
      l('Identifies the contracting parties before you sign.', 'يوضّح أطراف العقد قبل التوقيع.')
    ]
  ];

  const comparison = [
    [
      l('Getting started', 'البداية'),
      l('Start as an individual or with your company.', 'ابدأ كفرد أو من خلال شركتك.'),
      l('Create a profile describing your company and services.', 'أنشئ ملفًا يوضّح شركتك وخدماتك.')
    ],
    [
      l('Working on projects', 'العمل على المشاريع'),
      l('Write one brief and follow it through to a decision.', 'اكتب ملخصًا واحدًا لمشروعك وتابعه حتى اتخاذ القرار.'),
      l('Receive projects that match your categories.', 'استقبل مشاريع تناسب تخصصاتك.')
    ],
    [
      l('Offers and agreements', 'العروض والاتفاقيات'),
      l('Compare offers and ask suppliers for clarification.', 'قارن العروض واطلب توضيحات من الموردين.'),
      l('Send offers, make revisions, and follow your transactions.', 'أرسل العروض وعدّلها وتابع معاملاتك.')
    ]
  ];

  const groups = [
    {
      title: l('Manufacturing and materials', 'التصنيع والخامات'),
      slugs: ['manufacturing', 'apparel-manufacturing', 'food-processing', 'raw-materials', 'suppliers']
    },
    {
      title: l('Logistics and packaging', 'النقل والتغليف'),
      slugs: ['logistics', 'cold-chain-logistics', 'packaging-and-printing']
    },
    {
      title: l('Technology and marketing', 'التكنولوجيا والتسويق'),
      slugs: ['technology', 'software-development', 'ui-ux-design', 'digital-marketing']
    },
    {
      title: l('Construction and services', 'الإنشاءات والخدمات'),
      slugs: ['construction', 'engineering', 'hospitality-fit-out', 'accounting', 'consulting']
    }
  ];

  const faqs = [
    {
      q: l('Do I need a company to get started?', 'هل أحتاج إلى شركة حتى أبدأ؟'),
      a: l(
        'You can start as an individual and add your company details when your project requires them.',
        'يمكنك البدء كفرد، ثم إضافة بيانات شركتك عندما يتطلب مشروعك ذلك.'
      )
    },
    { q: t('faq2Q'), a: t('faq2A') },
    {
      q: t('faq3Q'),
      a: l(
        'After you approve your project requirements, the Blinkera team reviews them and shares a brief with suitable suppliers.',
        'بعد موافقتك على متطلبات مشروعك، يراجعها فريق Blinkera ويشارك ملخص المشروع مع الموردين المناسبين.'
      )
    },
    {
      q: t('faq4Q'),
      a: l(
        'No. Selected suppliers receive only the project brief prepared for them.',
        'لا. يستلم الموردون المختارون ملخص المشروع المُعدّ لهم فقط.'
      )
    }
  ];

  return (
    <div className="public-home overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Organization',
                '@id': `${readSiteOrigin()}/#organization`,
                name: 'Blinkera',
                alternateName: 'بلينكيرا',
                url: readSiteOrigin(),
                logo: `${readSiteOrigin()}/brand/blinkera-mark.png`
              },
              {
                '@type': 'WebSite',
                '@id': `${readSiteOrigin()}/#website`,
                name: 'Blinkera',
                url: `${readSiteOrigin()}/${ar ? 'ar' : 'en'}`,
                inLanguage: ['en', 'ar'],
                publisher: { '@id': `${readSiteOrigin()}/#organization` }
              }
            ]
          }).replace(/</g, '\\u003c')
        }}
      />
      <a className="bk-skip-link" href="#home-main">
        {l('Skip to main content', 'انتقل إلى المحتوى الرئيسي')}
      </a>
      <SiteHeader area="marketing" signedIn={signedIn} />

      <main id="home-main" tabIndex={-1}>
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

        <section className="pub-container pub-section" aria-labelledby="home-product">
          <div className="pub-section-head">
            <div>
              <h2 id="home-product">{l('Your project, from first draft to final offer', 'مشروعك من المسودة الأولى إلى العرض النهائي')}</h2>
              <p>{l('Keep requirements, supplier offers, and conversations together in one workspace.', 'اجمع المتطلبات وعروض الموردين والمحادثات في مساحة عمل واحدة.')}</p>
            </div>
          </div>
          <PublicProductPreview locale={locale} />
        </section>

        <section id="how-it-works" className="pub-band" aria-labelledby="home-how">
          <div className="pub-container pub-section">
            <div className="pub-section-head">
              <div>
                <h2 id="home-how">{l('From your requirements to a decision', 'من تحديد متطلباتك إلى اتخاذ القرار')}</h2>
                <p>{l('Our team coordinates the process. You approve what is shared and decide which offer to accept.', 'ينسّق فريقنا مراحل العمل، وأنت توافق على ما تتم مشاركته وتختار العرض المناسب.')}</p>
              </div>
              <Link href="/how-it-works" className="pub-link">{l('More about the process', 'المزيد عن مراحل العمل')}</Link>
            </div>
            <ol className="pub-timeline">
              {processRows.map((row, index) => (
                <li key={row[0]}>
                  <div className="pub-timeline-marker"><span>{index + 1}</span></div>
                  <h3>{row[0]}</h3>
                  <dl>
                    <div>
                      <dt>{l('Your role', 'دورك')}</dt>
                      <dd>{row[1]}</dd>
                    </div>
                    <div>
                      <dt>{l('Blinkera’s role', 'دور Blinkera')}</dt>
                      <dd>{row[2]}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="pub-container pub-section" aria-labelledby="home-paths">
          <div className="pub-section-head">
            <div>
              <h2 id="home-paths">{l('For buyers and suppliers', 'للمشترين والموردين')}</h2>
              <p>{l('Each side has a workspace suited to its work.', 'لكل طرف مساحة عمل تناسب طبيعة عمله.')}</p>
            </div>
          </div>
          <div className="pub-table-panel">
            <table className="pub-table pub-compare-table" data-table-native>
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">{l('Topic', 'الموضوع')}</span></th>
                  <th scope="col"><Link href="/for-buyers">{l('Buyers', 'المشترون')}</Link></th>
                  <th scope="col"><Link href="/for-providers">{l('Suppliers', 'الموردون')}</Link></th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((row) => (
                  <tr key={row[0]}>
                    <th scope="row">{row[0]}</th>
                    <td data-label={l('Buyers', 'المشترون')}>{row[1]}</td>
                    <td data-label={l('Suppliers', 'الموردون')}>{row[2]}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td><Link href={ideaHref} className="pub-link">{l('Start a project', 'ابدأ مشروعًا')}</Link></td>
                  <td><Link href={providerHref} className="pub-link">{l('Register as a supplier', 'سجّل كمورد')}</Link></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section id="categories" className="pub-band" aria-labelledby="home-categories">
          <div className="pub-container pub-section">
            <div className="pub-section-head">
              <div>
                <h2 id="home-categories">{t('categoriesHeading')}</h2>
                <p>{l('A single project can need several kinds of suppliers. Organize each part of the work separately.', 'قد يحتاج المشروع الواحد إلى أنواع مختلفة من الموردين. يمكنك تنظيم كل جزء من العمل على حدة.')}</p>
              </div>
            </div>
            <div className="pub-directory">
              {groups.map((group) => (
                <div key={group.title}>
                  <h3>{group.title}</h3>
                  <ul>
                    {group.slugs.map((slug) => {
                      const category = categoryCatalog.find((item) => item.slug === slug);
                      return category ? (
                        <li key={slug}>{categoryLabel(tLabels, category.slug, category.label)}</li>
                      ) : null;
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="pub-container pub-section pub-trust-section" aria-labelledby="home-trust">
          <div className="pub-section-head">
            <div>
              <h2 id="home-trust">{l('Privacy and decisions', 'الخصوصية واتخاذ القرار')}</h2>
              <p>{l('You decide what information is shared and which supplier you work with.', 'أنت تقرر المعلومات التي تتم مشاركتها والمورد الذي ستعمل معه.')}</p>
            </div>
            <Link href="/privacy" className="pub-link">{l('Read the privacy policy', 'اقرأ سياسة الخصوصية')}</Link>
          </div>
          <dl className="pub-definitions">
            <div>
              <dt>{l('Private drafts', 'مسودات خاصة')}</dt>
              <dd>{l('Suppliers receive a brief only after you approve the analysis and our team publishes the project.', 'لا يستلم الموردون ملخص المشروع إلا بعد موافقتك على التحليل ونشر فريقنا للمشروع.')}</dd>
            </div>
            <div>
              <dt>{l('Review by our team', 'مراجعة فريقنا')}</dt>
              <dd>{l('People review every project before publication and review recommendations before you decide.', 'يراجع فريقنا كل مشروع قبل نشره، ويراجع التوصيات قبل أن تتخذ قرارك.')}</dd>
            </div>
            <div>
              <dt>{l('Fees and contracts', 'الرسوم والعقود')}</dt>
              <dd>{l('Applicable service fees are shown before payment. You will know the contracting parties before signing.', 'تظهر رسوم الخدمة قبل الدفع، وتتعرّف على أطراف العقد قبل التوقيع.')}</dd>
            </div>
          </dl>
        </section>

        <section className="pub-band" aria-labelledby="home-faq">
          <div className="pub-container pub-section pub-faq-section">
            <div className="pub-section-head">
              <div><h2 id="home-faq">{l('Frequently asked questions', 'الأسئلة الشائعة')}</h2></div>
              <Link href="/faq" className="pub-link">{l('All questions', 'جميع الأسئلة')}</Link>
            </div>
            <div className="pub-faq-list">
              {faqs.map((item) => (
                <details key={item.q} className="pub-faq">
                  <summary><span>{item.q}</span><ChevronDown aria-hidden="true" /></summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="pub-container pub-final">
          <div className="marketing-cta-band">
            <div>
              <h2>{l('Start your project', 'ابدأ مشروعك')}</h2>
              <p>{l('Describe an idea you already have, or use the guided questions to find a starting point.', 'صف فكرة لديك بالفعل، أو استخدم الأسئلة الإرشادية لمعرفة نقطة البداية.')}</p>
            </div>
            <div className="marketing-actions">
              <Link href={ideaHref} className="button primary">{t('primaryCta')}</Link>
              <Link href="/start" className="button ghost">{l('Explore business ideas', 'استكشف أفكار المشاريع')}</Link>
              {signedIn ? <Link href="/account" className="button ghost">{l('My account', 'حسابي')}</Link> : null}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter area="marketing" />
    </div>
  );
}
