import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { PasswordField } from '@/components/PasswordField';
import { Link } from '@/i18n/navigation';
import { resetPasswordAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function PasswordResetPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; token?: string; email?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const query = await searchParams;
  const token = query.token ?? '';
  const email = query.email?.trim() ?? '';

  return (
    <AuthShell area="auth" title={t('newPasswordTitle')} lede={token ? t('resetTokenLede') : t('resetOtpLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {token ? (
        <form action={resetPasswordAction} className="auth-form">
          <input type="hidden" name="token" value={token} />
          <PasswordField
            id="password"
            name="password"
            label={t('newPassword')}
            autoComplete="new-password"
            minLength={12}
            hint={t('passwordHint')}
          />
          <PasswordField
            id="confirmPassword"
            name="confirmPassword"
            label={t('confirmNewPassword')}
            autoComplete="new-password"
            minLength={12}
          />
          <div className="auth-actions auth-actions-stack">
            <button className="primary auth-submit" type="submit">{t('updatePassword')}</button>
          </div>
        </form>
      ) : (
        <form action={resetPasswordAction} className="auth-form">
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
            />
          </div>
          <OtpCodeInput label={t('otpLabel')} hint={t('otpHint')} />
          <PasswordField
            id="password"
            name="password"
            label={t('newPassword')}
            autoComplete="new-password"
            minLength={12}
            hint={t('passwordHint')}
          />
          <PasswordField
            id="confirmPassword"
            name="confirmPassword"
            label={t('confirmNewPassword')}
            autoComplete="new-password"
            minLength={12}
          />
          <div className="auth-actions auth-actions-stack">
            <button className="primary auth-submit" type="submit">{t('updatePassword')}</button>
          </div>
        </form>
      )}
      <p className="auth-switch">
        <Link href="/account/password" className="text-link">{t('requestNewCode')}</Link>
      </p>
      <p className="auth-switch">
        <Link href="/login" className="text-link">{t('returnToSignIn')}</Link>
      </p>
    </AuthShell>
  );
}

export const generateMetadata = pageMetadata('/account/password/reset');
