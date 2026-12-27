import { AuthShell, FormMessage } from '@/components/AuthShell';
import { FormField } from '@/components/FormField';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { getGoogleClientId } from '@/lib/server/auth';
import { PasswordField } from '@/components/PasswordField';
import { safePostAuthPath } from '@blinkera/contracts/auth';
import { Link } from '@/i18n/navigation';
import { signInAction } from '@/lib/server/auth-actions';
import { getTranslations, setRequestLocale } from 'next-intl/server';

export const dynamic = 'force-dynamic';

const localOwnerEmail = 'omar@blinkera.local';
const localOwnerPassword = 'BlinkeraPlatform1!';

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
  const nextPath = safePostAuthPath(query.next);
  const isPlatformStaff = Boolean(
    nextPath
    && (
      nextPath === '/platform'
      || nextPath === '/ops'
      || nextPath.startsWith('/ops/')
      || nextPath === '/admin'
      || nextPath.startsWith('/admin/')
      || nextPath === '/finance'
      || nextPath === '/support'
      || nextPath === '/blinkera-ceo'
    )
  );
  const showLocalPrefill = isPlatformStaff && process.env.NODE_ENV !== 'production';

  return (
    <AuthShell
      area={isPlatformStaff ? 'ops' : 'auth'}
      title={isPlatformStaff ? t('opsSignInTitle') : t('signInTitle')}
      lede={isPlatformStaff ? t('opsSignInLede') : t('signInLede')}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {showLocalPrefill ? (
        <p className="auth-notice">{t('opsLocalPrefillHint')}</p>
      ) : null}
      <form action={signInAction} className="auth-form">
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
        <FormField
          id="email"
          label={tCommon('email')}
          required
          inputProps={{
            name: 'email',
            type: 'email',
            autoComplete: showLocalPrefill ? 'username' : 'email',
            maxLength: 254,
            defaultValue: showLocalPrefill ? localOwnerEmail : undefined,
            placeholder: t('emailPlaceholder')
          }}
        />
        <PasswordField
          id="password"
          name="password"
          label={tCommon('password')}
          autoComplete="current-password"
          placeholder={t('passwordPlaceholder')}
          defaultValue={showLocalPrefill ? localOwnerPassword : undefined}
        />
        <div className="auth-actions auth-actions-stack">
          <button className="primary auth-submit" type="submit">
            {tCommon('signIn')}
          </button>
          <Link className="text-link auth-forgot" href="/account/password">
            {t('forgotPassword')}
          </Link>
        </div>
      </form>
      {getGoogleClientId() ? <GoogleSignIn locale={locale} nextPath={nextPath} /> : null}
      {isPlatformStaff ? (
        <p className="muted">
          {t('opsPublicHint')}{' '}
          <Link href="/" className="text-link">{t('opsPublicLink')}</Link>
        </p>
      ) : (
        <p className="muted">
          {locale === 'ar' ? 'ليس لديك حساب؟' : 'New to Blinkera?'}{' '}
          <Link href="/join" className="text-link">{tCommon('createAccount')}</Link>
        </p>
      )}
    </AuthShell>
  );
}
