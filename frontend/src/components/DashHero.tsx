import Image from 'next/image';

/** Branded building + sky — used on every workspace page. */
const HERO_IMAGE = '/images/dash-hero-building.jpg';

export function DashHero({
  title,
  lede,
  breadcrumb,
  tone = 'customer',
  src,
  alt = '',
  compact = false
}: {
  title: string;
  lede?: string;
  breadcrumb?: string;
  tone?: 'customer' | 'provider' | 'ops' | 'hub';
  src?: string;
  alt?: string;
  compact?: boolean;
}) {
  const imageSrc = src ?? HERO_IMAGE;
  const toneClass = tone === 'ops' ? ' is-ops' : tone === 'provider' ? ' is-provider' : '';

  return (
    <section className={`dash-hero${compact ? ' is-compact' : ''}${toneClass}`}>
      <div className="dash-hero-atmosphere" aria-hidden />
      <div className="dash-hero-copy">
        {breadcrumb ? <p className="dash-hero-crumb">{breadcrumb}</p> : null}
        <h1 className="dash-hero-title">{title}</h1>
        {lede ? <p className="dash-hero-lede">{lede}</p> : null}
      </div>
      <div className="dash-hero-media" aria-hidden={alt ? undefined : true}>
        <Image
          src={imageSrc}
          alt={alt}
          fill
          priority
          className="dash-hero-image"
          sizes="(max-width: 900px) 100vw, 60vw"
        />
        <div className="dash-hero-fade dash-hero-fade-x" />
        <div className="dash-hero-fade dash-hero-fade-y" />
        <div className="dash-hero-glow" />
      </div>
    </section>
  );
}
