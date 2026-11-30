import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { WorkspaceArea } from '@/components/workspace';

export async function SiteFooter({
  area = 'marketing'
}: {
  area?: WorkspaceArea;
}) {
  const t = await getTranslations('Footer');
  const tCommon = await getTranslations('Common');

  return (
    <footer className="mt-20 border-t border-line bg-ink py-12 text-white/80">
      <div className="mx-auto grid w-[min(1120px,calc(100%-40px))] gap-8 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <p className="mb-2.5 font-display text-[1.6rem] text-white">{tCommon('brand')}</p>
          <p className="m-0 max-w-sm">{t('tagline')}</p>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">{t('customers')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li><Link href="/projects" className="text-white/90 no-underline">{t('customers')}</Link></li>
            <li><Link href="/register" className="text-white/90 no-underline">{tCommon('createAccount')}</Link></li>
            <li><Link href="/#how-it-works" className="text-white/90 no-underline">{t('howItWorks')}</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">{t('providers')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li><Link href="/opportunities" className="text-white/90 no-underline">{t('opportunities')}</Link></li>
            <li><Link href="/provider" className="text-white/90 no-underline">{t('companyProfile')}</Link></li>
            <li><Link href="/providers" className="text-white/90 no-underline">{t('publicDirectory')}</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-[0.95rem] text-white">{t('account')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            <li><Link href="/account" className="text-white/90 no-underline">{t('workspaceHub')}</Link></li>
            <li><Link href="/login" className="text-white/90 no-underline">{tCommon('signIn')}</Link></li>
            {area === 'ops' || area === 'hub' ? (
              <li><Link href="/admin" className="text-white/90 no-underline">{t('operations')}</Link></li>
            ) : null}
            <li><Link href="/account/password" className="text-white/90 no-underline">{t('passwordRecovery')}</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
