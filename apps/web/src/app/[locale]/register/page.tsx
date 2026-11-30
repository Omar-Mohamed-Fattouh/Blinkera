import { AuthShell, FormMessage } from '@/components/AuthShell';
import { registerAction } from '@/lib/server/auth-actions';
import { getTranslations, setRequestLocale } from 'next-intl/server';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;

  return (
    <AuthShell area="auth" title={t('registerTitle')} lede={t('registerLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      <form action={registerAction}>
        <div className="field">
          <label htmlFor="name">{tCommon('name')}</label>
          <input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="email">{tCommon('email')}</label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" />
        </div>
        <div className="field">
          <label htmlFor="password">{tCommon('password')}</label>
          <input id="password" name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" />
        </div>
        <div className="field">
          <label htmlFor="confirmPassword">{t('confirmPassword')}</label>
          <input id="confirmPassword" name="confirmPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password" />
        </div>
        <div className="actions">
          <button className="primary" type="submit">{tCommon('createAccount')}</button>
        </div>
      </form>
    </AuthShell>
  );
}
