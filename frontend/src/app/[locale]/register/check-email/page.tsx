import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { Link } from '@/i18n/navigation';
import { resendEmailOtpAction, verifyEmailOtpAction } from '@/lib/server/auth-actions';
import { readLatestLocalOutboxOtp } from '@/lib/server/email-outbox';

export const dynamic = 'force-dynamic';

export default async function CheckEmailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; email?: string; intent?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const query = await searchParams;
  const email = query.email?.trim() ?? '';
  const localOtp = email ? await readLatestLocalOutboxOtp(email) : null;

  return (
    <AuthShell area="auth" title={t('checkEmailTitle')} lede={t('checkEmailLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {localOtp?.usedFallback ? (
        <p className="notice" role="status">
          {t('checkEmailResendBlocked', { email, code: localOtp.otp })}
        </p>
      ) : localOtp?.mailtrapSandbox ? (
        <p className="notice" role="status">
          {t('checkEmailMailtrapSandbox', { code: localOtp.otp })}
        </p>
      ) : localOtp ? (
        <p className="notice" role="status">
          {t('checkEmailLocalCode', { code: localOtp.otp })}
        </p>
      ) : (
        <p className="auth-notice">{t('checkEmailRemote')}</p>
      )}
      <form action={verifyEmailOtpAction} className="auth-form">
        <input type="hidden" name="returnTo" value="/register/check-email" />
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
            placeholder={t('emailPlaceholder')}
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
        <input type="hidden" name="returnTo" value="/register/check-email" />
        <input type="hidden" name="purpose" value="email-verification" />
        <input type="hidden" name="email" value={email} />
        {!email ? (
          <div className="field">
            <label htmlFor="resend-email">{t('emailLabel')}</label>
            <input
              id="resend-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              suppressHydrationWarning
            />
          </div>
        ) : null}
        <div className="auth-actions auth-actions-stack">
          <button className="ghost auth-submit" type="submit" suppressHydrationWarning>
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
