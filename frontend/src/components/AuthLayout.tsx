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

  if (variant === 'register' || variant === 'login') {
    const steps = variant === 'login'
      ? [
          [ar ? 'سجّل دخولك' : 'Sign in', ar ? 'بريدك الإلكتروني وكلمة المرور.' : 'Your email and password.'],
          [ar ? 'افتح مساحة عملك' : 'Open your workspace', ar ? 'طلباتك وعروضك في مكان واحد.' : 'Your requests and offers in one place.'],
          [ar ? 'كمّل صفقاتك' : 'Continue your deals', ar ? 'تابع الاتفاقات من حيث وقفت.' : 'Pick up agreements where you left off.']
        ]
      : [
          [ar ? 'أنشئ حسابك' : 'Create your account', ar ? 'اسمك وبريدك الإلكتروني وكلمة المرور.' : 'Your name, email and password.'],
          [ar ? 'أكّد بريدك الإلكتروني' : 'Verify your email', ar ? 'هنبعتلك رمز من 6 أرقام.' : 'We’ll send you a 6-digit code.'],
          intent === 'customer'
            ? [ar ? 'اوصف احتياجك' : 'Describe your need', ar ? 'ابدأ تستقبل عروض من موردين مناسبين.' : 'Start receiving offers from suitable suppliers.']
            : [ar ? 'جهّز ملف نشاطك' : 'Set up your business profile', ar ? 'ابدأ تقدّم عروض على مشاريع تناسب شغلك.' : 'Start sending offers for projects that match your work.']
        ];
    const sideTitle = variant === 'login'
      ? (ar ? 'ارجع لصفقاتك من هنا.' : 'Pick up your deals from here.')
      : intent === 'customer'
        ? (ar ? 'خطوات قليلة لأول عرض.' : 'A few steps to your first offer.')
        : (ar ? 'خطوات قليلة لأول فرصة.' : 'A few steps to your first opportunity.');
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
          <p className="al-side-title">{sideTitle}</p>
          <ol className="al-steps">
            {steps.map(([label, body], index) => (
              <li
                key={label}
                aria-current={variant === 'register' && index === step ? 'step' : undefined}
                className={variant === 'register' && index < step ? 'is-done' : undefined}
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

  return null;
}
