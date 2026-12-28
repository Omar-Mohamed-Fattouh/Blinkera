import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { workspaceNav } from '@/components/workspace';
import './auth-layout.css';

export async function AuthLayout({
  variant,
  title,
  lede,
  eyebrow,
  intent = 'customer',
  step = 0,
  children
}: {
  variant: 'join' | 'register' | 'login';
  title: string;
  lede?: string;
  eyebrow?: React.ReactNode;
  intent?: 'customer' | 'provider';
  step?: 0 | 1;
  children: React.ReactNode;
}) {
  const [locale, tCommon, tNav, tAuth] = await Promise.all([
    getLocale(),
    getTranslations('Common'),
    getTranslations('Nav'),
    getTranslations('Auth')
  ]);
  const ar = locale === 'ar';
  const brand = (tone: 'default' | 'on-dark' = 'default') => (
    <Link href="/" className="al-brand">
      <BrandLogo label={tCommon('brand')} size="md" eager tone={tone} />
    </Link>
  );
  const nav = (
    <nav className="al-nav" aria-label={ar ? 'روابط الموقع' : 'Site navigation'}>
      {workspaceNav.marketing.map((item) => (
        <Link key={item.href} href={item.href}>{tNav(item.labelKey)}</Link>
      ))}
    </nav>
  );
  const head = (
    <div className="al-head">
      {eyebrow}
      <h1>{title}</h1>
      {lede ? <p>{lede}</p> : null}
    </div>
  );

  if (variant === 'join') {
    return (
      <div className="al al-join">
        <header className="al-top">
          {brand()}
          <div className="al-top-end">
            <p className="al-top-switch">
              <span>{tAuth('haveAccount')}</span>{' '}
              <Link href="/login">{tCommon('signIn')}</Link>
            </p>
            <LanguageSwitcher />
          </div>
        </header>
        <main className="al-join-panel">
          {head}
          {children}
        </main>
      </div>
    );
  }

  if (variant === 'register') {
    const steps = [
      [ar ? 'أنشئ حسابك' : 'Create your account', ar ? 'اسمك وبريدك الإلكتروني وكلمة المرور.' : 'Your name, email and password.'],
      [ar ? 'أكّد بريدك الإلكتروني' : 'Verify your email', ar ? 'هنبعتلك رمز من 6 أرقام.' : 'We’ll send you a 6-digit code.'],
      intent === 'customer'
        ? [ar ? 'اوصف احتياجك' : 'Describe your need', ar ? 'ابدأ تستقبل عروض من موردين مناسبين.' : 'Start receiving offers from suitable suppliers.']
        : [ar ? 'جهّز ملف نشاطك' : 'Set up your business profile', ar ? 'ابدأ تقدّم عروض على مشاريع تناسب شغلك.' : 'Start sending offers for projects that match your work.']
    ];
    return (
      <div className="al al-register">
        <div className="al-register-main">
          <header className="al-top">
            {brand()}
            <LanguageSwitcher />
          </header>
          <main className="al-register-form">
            {head}
            {children}
          </main>
        </div>
        <aside className="al-register-side">
          {nav}
          <p className="al-side-title">
            {intent === 'customer'
              ? (ar ? 'خطوات قليلة لأول عرض.' : 'A few steps to your first offer.')
              : (ar ? 'خطوات قليلة لأول فرصة.' : 'A few steps to your first opportunity.')}
          </p>
          <ol className="al-steps">
            {steps.map(([label, body], index) => (
              <li
                key={label}
                aria-current={index === step ? 'step' : undefined}
                className={index < step ? 'is-done' : undefined}
              >
                <span className="al-step-num" aria-hidden="true">{index + 1}</span>
                <span><strong>{label}</strong><small>{body}</small></span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    );
  }

  const previews = [
    [ar ? 'فرصة جديدة مناسبة' : 'New matched opportunity', ar ? 'تناسب قدراتك المسجلة' : 'Fits your listed capabilities', ar ? 'مراجعة' : 'Review', 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z'],
    [ar ? 'طلب توضيح' : 'Clarification requested', ar ? 'رد عشان الصفقة تكمل' : 'Answer to keep the deal moving', ar ? 'رد' : 'Reply', 'M5 5h14v11H9l-4 3V5Z'],
    [ar ? 'الاتفاق جاهز' : 'Agreement ready', ar ? 'راجع الشروط قبل التوقيع' : 'Review the terms before signing', ar ? 'فتح' : 'Open', 'M5 12.5l4.5 4.5L19 7.5']
  ];
  return (
    <div className="al al-login">
      <header className="al-top al-login-top">
        {brand('on-dark')}
        <div className="al-top-end">
          {nav}
          <LanguageSwitcher tone="dark" />
        </div>
      </header>
      <main className="al-login-body">
        <div className="al-login-intro">
          <p className="al-login-headline">
            {ar ? <>صفقتك الجاية <em>مستنياك.</em></> : <>Your next deal is <em>waiting for you.</em></>}
          </p>
          <div className="al-previews" aria-hidden="true">
            {previews.map(([label, body, action, path]) => (
              <div className="al-preview" key={label}>
                <span className="al-preview-icon">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={path} /></svg>
                </span>
                <span className="al-preview-copy"><strong>{label}</strong><small>{body}</small></span>
                <span className="al-preview-action">{action}</span>
              </div>
            ))}
          </div>
        </div>
        <section className="al-login-card">
          {head}
          {children}
        </section>
      </main>
    </div>
  );
}
