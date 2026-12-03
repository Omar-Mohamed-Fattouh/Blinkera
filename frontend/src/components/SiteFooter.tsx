import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import type { WorkspaceArea } from '@/components/workspace';

export async function SiteFooter({
  area = 'marketing'
}: {
  area?: WorkspaceArea;
}) {
  const t = await getTranslations('Footer');
  const tCommon = await getTranslations('Common');
  const year = new Date().getFullYear();

  const customerLinks = [
    { href: '/for-buyers', label: t('forBuyers') },
    { href: '/join?intent=customer', label: tCommon('createAccount') },
    { href: '/how-it-works', label: t('howItWorks') }
  ] as const;

  const providerLinks = [
    { href: '/for-providers', label: t('forProviders') },
    { href: '/join?intent=provider', label: t('companyProfile') },
    { href: '/opportunities', label: t('opportunities') }
  ] as const;

  const companyLinks = [
    { href: '/about', label: t('about') },
    { href: '/contact', label: t('contact') },
    { href: '/faq', label: t('faq') },
    { href: '/login', label: tCommon('signIn') },
    ...(area === 'ops' ? [{ href: '/ops', label: t('operations') }] : [])
  ] as const;

  const legalLinks = [
    { href: '/terms', label: t('terms') },
    { href: '/privacy', label: t('privacy') }
  ] as const;

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-main">
          <div className="site-footer-brand">
            <Link href="/" className="site-footer-brand-link no-underline">
              <BrandLogo
                label={tCommon('brand')}
                size="lg"
                tone="on-dark"
                wordmarkClassName="text-[1.45rem]"
              />
            </Link>
            <p className="site-footer-tagline">{t('tagline')}</p>
          </div>

          <nav className="site-footer-nav" aria-label={tCommon('brand')}>
            <div className="site-footer-col">
              <h3 className="site-footer-heading">{t('customers')}</h3>
              <ul className="site-footer-list">
                {customerLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="site-footer-link">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="site-footer-col">
              <h3 className="site-footer-heading">{t('providers')}</h3>
              <ul className="site-footer-list">
                {providerLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="site-footer-link">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="site-footer-col">
              <h3 className="site-footer-heading">{t('company')}</h3>
              <ul className="site-footer-list">
                {companyLinks.map((link) => (
                  <li key={`${link.href}-${link.label}`}>
                    <Link href={link.href} className="site-footer-link">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="site-footer-col">
              <h3 className="site-footer-heading">{t('legal')}</h3>
              <ul className="site-footer-list">
                {legalLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="site-footer-link">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>

        <div className="site-footer-bottom">
          <p className="site-footer-copy">
            © {year} {tCommon('brand')}. {t('rights')}
          </p>
          <div className="site-footer-bottom-links">
            {legalLinks.map((link) => (
              <Link key={`bottom-${link.href}`} href={link.href} className="site-footer-link is-quiet">
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
