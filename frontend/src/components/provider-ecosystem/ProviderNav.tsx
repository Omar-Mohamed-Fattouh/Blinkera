'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { styles as s, useEco } from './common';
import { providerSections } from './sections';

export function ProviderNav({ section, children, financeOnly = false }: { section: string; children: ReactNode; financeOnly?: boolean }) {
  const { t, locale, href } = useEco();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const container = nav.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!container || !active || container.scrollWidth <= container.clientWidth) return;
    const outer = container.getBoundingClientRect();
    const inner = active.getBoundingClientRect();
    if (inner.left < outer.left) container.scrollLeft -= outer.left - inner.left;
    else if (inner.right > outer.right) container.scrollLeft += inner.right - outer.right;
  }, [section]);
  const groups = [
    ['business', t('Business', 'النشاط')],
    ['work', t('Work', 'العمل')],
    ['settings', t('Account', 'الحساب')]
  ] as const;
  return (
    <div className={s.layout}>
      <nav ref={nav} className={s.nav} aria-label={t('Provider workspace', 'مساحة عمل المورد')}>
        {groups.filter(([group]) => !financeOnly || group === 'settings').map(([group, label]) => (
          <div key={group} style={{ display: 'contents' }}>
            <div className={s.navGroup}>{label}</div>
            {providerSections.filter((item) => item.group === group && (!financeOnly || ['billing', 'settings'].includes(item.key))).map((item) => (
              <a
                key={item.key}
                href={href(`/provider/workspace/${item.key}`)}
                className={section === item.key ? s.active : undefined}
                aria-current={section === item.key ? 'page' : undefined}
              >
                {locale === 'ar' ? item.ar : item.en}
              </a>
            ))}
          </div>
        ))}
      </nav>
      <div className={s.content}>{children}</div>
    </div>
  );
}
