import { pageMetadata } from '@/lib/seo';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { AuthLayout } from '@/components/AuthLayout';
import { FormField } from '@/components/FormField';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { getGoogleClientId } from '@/lib/server/auth';
import { PasswordField } from '@/components/PasswordField';
import { SubmitButton } from '@/components/SubmitButton';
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

  const content = (
    <>
      <FormMessage error={query.error} notice={query.notice} />
      {showLocalPrefill ? (
        <p className="auth-notice">{t('opsLocalPrefillHint')}</p>
      ) : null}
      {getGoogleClientId() ? <GoogleSignIn locale={locale} nextPath={nextPath} /> : null}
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
          textToggle
          labelAction={<Link className="auth-forgot" href="/account/password">{t('forgotPassword')}</Link>}
        />
        <div className="auth-actions auth-actions-stack">
          <SubmitButton
            className="primary auth-submit"
            pendingLabel={locale === 'ar' ? 'جارٍ تسجيل الدخول…' : 'Signing in…'}
          >
            {tCommon('signIn')}
          </SubmitButton>
        </div>
      </form>
      {isPlatformStaff ? (
        <p className="muted">
          {t('opsPublicHint')}{' '}
          <Link href="/" className="text-link">{t('opsPublicLink')}</Link>
        </p>
      ) : (
        <p className="auth-switch">
          {locale === 'ar' ? 'ليس لديك حساب؟' : 'New to Blinkera?'}{' '}
          <Link href="/join">{tCommon('createAccount')}</Link>
        </p>
      )}
    </>
  );

  return isPlatformStaff ? (
    <AuthShell area="ops" title={t('opsSignInTitle')} lede={t('opsSignInLede')}>{content}</AuthShell>
  ) : (
    <AuthLayout variant="login" title={t('signInTitle')} lede={t('signInLede')}>{content}</AuthLayout>
  );
}

export const generateMetadata = pageMetadata('/login');
