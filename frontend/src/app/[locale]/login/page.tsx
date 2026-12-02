import { AuthShell, FormMessage } from '@/components/AuthShell';
import { FormField } from '@/components/FormField';
import { PasswordField } from '@/components/PasswordField';
import { safePostAuthPath } from '@blinkera/contracts/auth';
import { Link } from '@/i18n/navigation';
import { signInAction } from '@/lib/server/auth-actions';
import { getTranslations, setRequestLocale } from 'next-intl/server';

export const dynamic = 'force-dynamic';

const localOpsEmail = 'ops@blinkera.local';
const localOpsPassword = 'BlinkeraOpsLocal1!';
const localCeoEmail = 'ceo@blinkera.local';
const localCeoPassword = 'BlinkeraCeoLocal1!';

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
  const isOps = nextPath === '/ops';
  const isCeo = nextPath === '/blinkera-ceo';
  const showLocalOpsPrefill = isOps && process.env.NODE_ENV !== 'production';
  const showLocalCeoPrefill = isCeo && process.env.NODE_ENV !== 'production';
  const prefillEmail = showLocalOpsPrefill
    ? localOpsEmail
    : showLocalCeoPrefill
      ? localCeoEmail
      : undefined;
  const prefillPassword = showLocalOpsPrefill
    ? localOpsPassword
    : showLocalCeoPrefill
      ? localCeoPassword
      : undefined;

  return (
    <AuthShell
      area={isOps || isCeo ? 'ops' : 'auth'}
      panel={isOps || isCeo ? 'none' : 'login'}
      title={isOps ? t('opsSignInTitle') : isCeo ? t('ceoSignInTitle') : t('signInTitle')}
      lede={isOps ? t('opsSignInLede') : isCeo ? t('ceoSignInLede') : t('signInLede')}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {showLocalOpsPrefill ? (
        <p className="auth-notice">{t('opsLocalPrefillHint')}</p>
      ) : null}
      {showLocalCeoPrefill ? (
        <p className="auth-notice">{t('ceoLocalPrefillHint')}</p>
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
            autoComplete: prefillEmail ? 'username' : 'email',
            maxLength: 254,
            defaultValue: prefillEmail,
            placeholder: t('emailPlaceholder')
          }}
        />
        <PasswordField
          id="password"
          name="password"
          label={tCommon('password')}
          autoComplete="current-password"
          placeholder={t('passwordPlaceholder')}
          defaultValue={prefillPassword}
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
      {isOps || isCeo ? (
        <p className="auth-switch">
          {isOps ? t('opsCeoHint') : t('ceoOpsHint')}{' '}
          <Link
            href={isOps ? '/login?next=%2Fblinkera-ceo' : '/ops'}
            className="text-link"
          >
            {isOps ? t('opsCeoLink') : t('ceoOpsLink')}
          </Link>
        </p>
      ) : (
        <p className="auth-switch">
          {t('needAccount')}{' '}
          <Link href="/join" className="text-link">{tCommon('createAccount')}</Link>
        </p>
      )}
    </AuthShell>
  );
}
