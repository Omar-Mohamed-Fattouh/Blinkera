import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { Link } from '@/i18n/navigation';
import { resendEmailOtpAction, verifyEmailOtpAction } from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function VerifyEmailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; email?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const query = await searchParams;
  const session = await getAuth().api.getSession({ headers: await headers() });
  const email = query.email?.trim() || session?.user.email || '';

  if (session?.user.emailVerified) {
    return (
      <AuthShell area="auth" title={t('verifyEmailTitle')} lede={t('verifyEmailAlreadyDone')}>
        <div className="auth-actions auth-actions-stack">
          <Link href="/account" className="button primary auth-submit">{t('openAccount')}</Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="auth" title={t('verifyEmailTitle')} lede={t('verifyEmailLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      <p className="auth-notice">{t('checkEmailRemote')}</p>
      <form action={verifyEmailOtpAction} className="auth-form">
        <input type="hidden" name="returnTo" value="/account/verify-email" />
        <div className="field">
          <label htmlFor="email">{t('emailLabel')}</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            defaultValue={email}
            suppressHydrationWarning
          />
        </div>
        <OtpCodeInput label={t('otpLabel')} hint={t('otpHint')} />
        <div className="auth-actions auth-actions-stack">
          <button className="primary auth-submit" type="submit" suppressHydrationWarning>
            {t('verifyOtp')}
          </button>
        </div>
      </form>
      <form action={resendEmailOtpAction} className="auth-form">
        <input type="hidden" name="returnTo" value="/account/verify-email" />
        <input type="hidden" name="purpose" value="email-verification" />
        <input type="hidden" name="email" value={email} />
        <div className="auth-actions auth-actions-stack">
          <button className="ghost auth-submit" type="submit" disabled={!email} suppressHydrationWarning>
            {t('resendOtp')}
          </button>
        </div>
      </form>
      <p className="auth-switch">
        <Link href="/login" className="text-link">{t('returnToSignIn')}</Link>
      </p>
    </AuthShell>
  );
}
