import Image from 'next/image';

const markSrc = '/brand/blinkera-mark.png';

type BrandLogoProps = {
  label: string;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  showWordmark?: boolean;
  tone?: 'default' | 'on-dark';
  className?: string;
  wordmarkClassName?: string;
  eager?: boolean;
};

const markSize = {
  sm: 22,
  md: 28,
  lg: 36,
  hero: 88
} as const;

export function BrandLogo({
  label,
  size = 'md',
  showWordmark = true,
  tone = 'default',
  className = '',
  wordmarkClassName = '',
  eager = false
}: BrandLogoProps) {
  const px = markSize[size];
  const wordTone = tone === 'on-dark' ? 'is-on-dark' : 'is-brand';

  return (
    <span className={`brand-logo ${className}`.trim()} aria-label={label}>
      <Image
        src={markSrc}
        alt=""
        width={px}
        height={px}
        className={`brand-logo-mark${tone === 'on-dark' ? ' is-on-dark' : ''}`}
        loading={eager ? 'eager' : 'lazy'}
      />
      {showWordmark ? (
        <span className={`brand-logo-word ${wordTone} ${wordmarkClassName}`.trim()}>{label}</span>
      ) : (
        <span className="sr-only">{label}</span>
      )}
    </span>
  );
}
