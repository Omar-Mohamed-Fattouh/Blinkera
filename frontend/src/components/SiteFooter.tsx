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

  return (
    <footer className="mt-20 border-t border-line bg-[#061510] py-12 text-white/75">
      <div className="mx-auto grid w-[min(1120px,calc(100%-40px))] gap-8 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <p className="mb-2.5">
            <BrandLogo
              label={tCommon('brand')}
              size="lg"
              tone="on-dark"
              wordmarkClassName="text-[1.55rem]"
            />
          </p>
          <p className="m-0 max-w-sm text-white/65">{t('tagline')}</p>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">{t('customers')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li>
              <Link href="/for-buyers" className="text-white/80 no-underline hover:text-white">
                {t('forBuyers')}
              </Link>
            </li>
            <li>
              <Link href="/join?intent=customer" className="text-white/80 no-underline hover:text-white">
                {tCommon('createAccount')}
              </Link>
            </li>
            <li>
              <Link href="/how-it-works" className="text-white/80 no-underline hover:text-white">
                {t('howItWorks')}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">{t('providers')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li>
              <Link href="/for-providers" className="text-white/80 no-underline hover:text-white">
                {t('forProviders')}
              </Link>
            </li>
            <li>
              <Link href="/join?intent=provider" className="text-white/80 no-underline hover:text-white">
                {t('companyProfile')}
              </Link>
            </li>
            <li>
              <Link href="/opportunities" className="text-white/80 no-underline hover:text-white">
                {t('opportunities')}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">{t('company')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li>
              <Link href="/about" className="text-white/80 no-underline hover:text-white">
                {t('about')}
              </Link>
            </li>
            <li>
              <Link href="/contact" className="text-white/80 no-underline hover:text-white">
                {t('contact')}
              </Link>
            </li>
            <li>
              <Link href="/faq" className="text-white/80 no-underline hover:text-white">
                {t('faq')}
              </Link>
            </li>
            <li>
              <Link href="/terms" className="text-white/80 no-underline hover:text-white">
                {t('terms')}
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="text-white/80 no-underline hover:text-white">
                {t('privacy')}
              </Link>
            </li>
            <li>
              <Link href="/login" className="text-white/80 no-underline hover:text-white">
                {tCommon('signIn')}
              </Link>
            </li>
            {area === 'ops' ? (
              <li>
                <Link href="/ops" className="text-white/80 no-underline hover:text-white">
                  {t('operations')}
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      </div>
    </footer>
  );
}
