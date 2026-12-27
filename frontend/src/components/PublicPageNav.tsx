'use client';

import { Link, usePathname } from '@/i18n/navigation';

export function PublicPageNav({ locale }: { locale: string }) {
  const pathname = usePathname();
  const ar = locale === 'ar';
  const links = [
    { href: '/how-it-works', label: ar ? 'كيف تعمل المنصة' : 'How it works' },
    { href: '/for-buyers', label: ar ? 'للمشترين' : 'For buyers' },
    { href: '/for-providers', label: ar ? 'للموردين' : 'For suppliers' },
    { href: '/about', label: ar ? 'عن Blinkera' : 'About Blinkera' },
    { href: '/faq', label: ar ? 'الأسئلة الشائعة' : 'FAQ' },
    { href: '/contact', label: ar ? 'تواصل معنا' : 'Contact' }
  ];

  return (
    <nav className="pub-page-nav" aria-label={ar ? 'صفحات Blinkera' : 'Blinkera pages'}>
      <p>{ar ? 'تعرّف على Blinkera' : 'About the platform'}</p>
      <div>
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={pathname === link.href ? 'page' : undefined}
            className={pathname === link.href ? 'is-active' : undefined}
          >
            {link.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
