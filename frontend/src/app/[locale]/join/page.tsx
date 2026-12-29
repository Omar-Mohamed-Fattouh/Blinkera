import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { signupIntentSchema } from '@blinkera/contracts/auth';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { AuthLayout } from '@/components/AuthLayout';
import { SubmitButton } from '@/components/SubmitButton';
import { Link } from '@/i18n/navigation';
import { selectSignupIntentAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function JoinPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; intent?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Join');
  const query = await searchParams;
  const preset = signupIntentSchema.safeParse(query.intent);

  if (preset.success) {
    const isCustomer = preset.data === 'customer';
    return (
      <AuthShell
        area="auth"
        title={t('title')}
        lede={isCustomer ? t('customerConfirmLede') : t('providerConfirmLede')}
      >
        <FormMessage error={query.error} notice={query.notice} />
        <form action={selectSignupIntentAction} className="auth-form">
          <input type="hidden" name="intent" value={preset.data} />
          <div className="auth-actions auth-actions-stack">
            <SubmitButton
              className="primary auth-submit"
              pendingLabel={locale === 'ar' ? 'جارٍ المتابعة…' : 'Continuing…'}
            >
              {isCustomer ? t('customerCta') : t('providerCta')}
            </SubmitButton>
            <Link href="/join" className="button ghost">
              {t('chooseOther')}
            </Link>
          </div>
        </form>
      </AuthShell>
    );
  }

  const ar = locale === 'ar';
  const paths = [
    {
      intent: 'customer',
      kicker: ar ? 'مشتري' : 'Buyer',
      title: ar ? 'عندي احتياج' : 'I have a need',
      body: ar ? 'اوصف مشروعك واستقبل عروض من موردين مناسبين.' : 'Describe your project and get offers from suitable suppliers.',
      icon: 'M6 3h8l4 4v14H6V3Zm8 0v4h4M9 12h6M9 16h4'
    },
    {
      intent: 'provider',
      kicker: ar ? 'مورد' : 'Supplier',
      title: ar ? 'بقدّم حلول' : 'I offer solutions',
      body: ar ? 'قدّم عروض على مشاريع تناسب شغلك.' : 'Send offers for projects that match your work.',
      icon: 'M3 21h18M5 21V6l8-3v18M13 9h6v12M9 9v.01M9 13v.01M16 13v.01'
    }
  ];

  return (
    <AuthLayout
      variant="join"
      title={t('title')}
      lede={ar ? 'من احتياج مشروعك إلى اتفاق موقّع.' : 'From a business need to a signed agreement.'}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <div className="al-paths">
        {paths.map((path) => (
          <form key={path.intent} action={selectSignupIntentAction}>
            <input type="hidden" name="intent" value={path.intent} />
            <button type="submit" className="al-path">
              <span className="al-path-art" aria-hidden="true">
                <span>
                  <svg viewBox="0 0 24 24" width="52" height="52" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
                    <path d={path.icon} />
                  </svg>
                </span>
              </span>
              <span className="al-path-kicker">{path.kicker}</span>
              <span className="al-path-title">{path.title} <span className="al-arrow" aria-hidden="true">→</span></span>
              <span className="al-path-body">{path.body}</span>
            </button>
          </form>
        ))}
      </div>
    </AuthLayout>
  );
}

export const generateMetadata = pageMetadata('/join');
