import { getLocale } from 'next-intl/server';
import { PublicPageNav } from '@/components/PublicPageNav';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export async function MarketingShell({
  title,
  lede,
  actions,
  variant = 'default',
  children
}: {
  variant?: 'default' | 'reading';
  title: string;
  lede: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [identity, locale] = await Promise.all([readDashboardIdentity(), getLocale()]);

  return (
    <div className={`marketing-shell pub-marketing${variant === 'reading' ? ' is-reading' : ''}`}>
      <SiteHeader
        area="marketing"
        signedIn={Boolean(identity)}
        userName={identity?.userName}
        userEmail={identity?.userEmail}
        userImage={identity?.userImage}
        activeOrganizationName={identity?.organizationName}
        unreadNotificationCount={identity?.unreadNotificationCount ?? 0}
      />

      <main className="marketing-page">
        <div className="pub-marketing-layout">
          {variant === 'default' ? <PublicPageNav locale={locale} /> : null}
          <div className="pub-marketing-main">
            <section className="marketing-hero" aria-labelledby="marketing-hero-title">
              <div className="marketing-hero-inner">
                <div className="marketing-hero-copy">
                  <h1 id="marketing-hero-title" className="marketing-title">{title}</h1>
                  <p className="marketing-lede">{lede}</p>
                </div>
                {actions ? <div className="marketing-actions">{actions}</div> : null}
              </div>
            </section>
            <div className="marketing-body">{children}</div>
          </div>
        </div>
      </main>

      <SiteFooter area="marketing" />
    </div>
  );
}
