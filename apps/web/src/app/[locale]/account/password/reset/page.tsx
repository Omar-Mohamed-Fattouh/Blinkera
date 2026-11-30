import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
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
    <AuthShell area="auth" title={t('newPasswordTitle')} lede={t('resetTokenLede')}>
      <FormMessage error={query.error} />
      {token ? (
        <form action={resetPasswordAction}>
          <input type="hidden" name="token" value={token} />
          <div className="field">
            <label htmlFor="password">{t('newPassword')}</label>
            <input id="password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
          </div>
          <div className="field">
            <label htmlFor="confirmPassword">{t('confirmNewPassword')}</label>
            <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
          </div>
          <div className="actions">
            <button className="primary" type="submit">{t('updatePassword')}</button>
          </div>
        </form>
      ) : (
        <p className="error" role="alert">{t('missingToken')}</p>
      )}
    </AuthShell>
  );
}
