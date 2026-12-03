import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export async function MarketingShell({
  title,
  lede,
  eyebrow,
  imageSrc,
  imageAlt,
  actions,
  children
}: {
  title: string;
  lede: string;
  eyebrow?: string;
  imageSrc?: string;
  imageAlt?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const identity = await readDashboardIdentity();

  return (
    <div className="marketing-shell">
      <SiteHeader
        area="marketing"
        signedIn={Boolean(identity)}
        userName={identity?.userName}
        userEmail={identity?.userEmail}
        userImage={identity?.userImage}
        activeOrganizationName={identity?.organizationName}
        unreadNotificationCount={identity?.unreadNotificationCount ?? 0}
      />

      <section className="marketing-hero" aria-labelledby="marketing-hero-title">
        <div className="marketing-hero-inner">
          <div className="marketing-hero-copy">
            {eyebrow ? <p className="marketing-eyebrow">{eyebrow}</p> : null}
            <h1 id="marketing-hero-title" className="marketing-title">
              {title}
            </h1>
            <p className="marketing-lede">{lede}</p>
            {actions ? <div className="marketing-actions">{actions}</div> : null}
          </div>
          {imageSrc ? (
            <figure className="marketing-hero-media">
              <img src={imageSrc} alt={imageAlt || ''} />
            </figure>
          ) : null}
        </div>
      </section>

      <main className="marketing-page">
        <div className="marketing-body">{children}</div>
      </main>

      <SiteFooter area="marketing" />
    </div>
  );
}
