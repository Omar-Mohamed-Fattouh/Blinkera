import { getLocale, getTranslations } from 'next-intl/server';
import { ArrowRight, ArrowUp } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import type { WorkspaceArea } from '@/components/workspace';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export async function SiteFooter({
  area = 'marketing'
}: {
  area?: WorkspaceArea;
}) {
  const t = await getTranslations('Footer');
  const tCommon = await getTranslations('Common');
  const locale = await getLocale();
  const ar = locale === 'ar';
  const l = (en: string, arabic: string) => (ar ? arabic : en);
  const identity = await readDashboardIdentity();
  const year = new Date().getFullYear();

  const columns: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
    {
      title: t('customers'),
      links: [
        { href: '/for-buyers', label: t('forBuyers') },
        { href: '/start', label: l('Explore business ideas', 'استكشف أفكار المشاريع') },
        { href: identity ? '/projects/new' : '/join?intent=customer', label: l('Start a project', 'ابدأ مشروعًا') }
      ]
    },
    {
      title: t('providers'),
      links: [
        { href: '/for-providers', label: t('forProviders') },
        {
          href: identity ? '/organizations/new?kind=provider' : '/join?intent=provider',
          label: t('companyProfile')
        },
        ...(identity ? [{ href: '/providers', label: l('Supplier directory', 'دليل الموردين') }] : [])
      ]
    },
    {
      title: t('company'),
      links: [
        { href: '/about', label: t('about') },
        { href: '/how-it-works', label: t('howItWorks') },
        { href: '/contact', label: t('contact') }
      ]
    },
    {
      title: l('Help and account', 'المساعدة والحساب'),
      links: [
        { href: '/faq', label: t('faq') },
        { href: identity ? '/support' : '/contact', label: l('Get support', 'احصل على المساعدة') },
        identity
          ? { href: '/account', label: l('My account', 'حسابي') }
          : { href: '/login', label: tCommon('signIn') },
        ...(area === 'ops' && identity?.workspaceArea === 'ops'
          ? [{ href: '/ops', label: t('operations') }]
          : [])
      ]
    }
  ];

  return (
    <footer className="site-footer pub-footer">
      <div className="pub-footer-inner">
        <div className="pub-footer-top">
          <div className="pub-footer-brand">
            <Link prefetch={false} href="/" className="site-footer-brand-link no-underline">
              <BrandLogo
                label={tCommon('brand')}
                size="lg"
                tone="on-dark"
                wordmarkClassName="text-[1.65rem]"
              />
            </Link>
            <p>{t('tagline')}</p>
          </div>
          <div className="pub-footer-invite">
            <p>{l('Have a project in mind?', 'هل تفكر في مشروع؟')}</p>
            <Link prefetch={false}
              href={identity ? '/projects/new' : '/join?intent=customer'}
              className="pub-footer-cta"
            >
              {l('Let’s get started', 'لنبدأ الآن')}
              <ArrowRight className="pub-arrow" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <nav className="pub-footer-nav" aria-label={l('Footer navigation', 'روابط أسفل الصفحة')}>
          {columns.map((column) => (
            <div key={column.title} className="pub-footer-col">
              <h2>{column.title}</h2>
              <ul>
                {column.links.map((link) => (
                  <li key={`${link.href}-${link.label}`}>
                    <Link prefetch={false} href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="pub-footer-bottom">
          <p>© {year} {tCommon('brand')}. {t('rights')}</p>
          <div className="pub-footer-bottom-links">
            <Link prefetch={false} href="/terms">{t('terms')}</Link>
            <Link prefetch={false} href="/privacy">{t('privacy')}</Link>
            <LanguageSwitcher tone="dark" />
            <a href="#top" className="pub-footer-back" aria-label={l('Back to top', 'العودة إلى الأعلى')} title={l('Back to top', 'العودة إلى الأعلى')}>
              <ArrowUp aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
