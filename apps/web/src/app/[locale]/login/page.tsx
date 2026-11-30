import { AuthShell, FormMessage } from '@/components/AuthShell';
import { safeInvitationPath } from '@blinkera/contracts/auth';
import { Link } from '@/i18n/navigation';
import { signInAction } from '@/lib/server/auth-actions';
import { getTranslations, setRequestLocale } from 'next-intl/server';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; next?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;
  const nextPath = safeInvitationPath(query.next);

  return (
    <AuthShell area="auth" title={t('signInTitle')} lede={t('signInLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      <form action={signInAction}>
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
        <div className="field">
          <label htmlFor="email">{tCommon('email')}</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </div>
        <div className="field">
          <label htmlFor="password">{tCommon('password')}</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
        </div>
        <div className="actions">
          <Link className="text-link" href="/account/password">{t('forgotPassword')}</Link>
          <button className="primary" type="submit">{tCommon('signIn')}</button>
        </div>
      </form>
    </AuthShell>
  );
}
