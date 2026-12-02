import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { PasswordField } from '@/components/PasswordField';
import { Link } from '@/i18n/navigation';
import { resetPasswordAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function PasswordResetPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; token?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const query = await searchParams;
  const token = query.token ?? '';

  return (
    <AuthShell area="auth" panel="login" title={t('newPasswordTitle')} lede={t('resetTokenLede')}>
      <FormMessage error={query.error} />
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
        <p className="error auth-alert" role="alert">{t('missingToken')}</p>
      )}
      <p className="auth-switch">
        <Link href="/login" className="text-link">{t('returnToSignIn')}</Link>
      </p>
    </AuthShell>
  );
}
