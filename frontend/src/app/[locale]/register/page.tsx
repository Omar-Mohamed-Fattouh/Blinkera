import { getTranslations, setRequestLocale } from 'next-intl/server';
import { signupIntentSchema } from '@blinkera/contracts/auth';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { FormField } from '@/components/FormField';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { getGoogleClientId } from '@/lib/server/auth';
import { PasswordField } from '@/components/PasswordField';
import { SubmitButton } from '@/components/SubmitButton';
import { Link } from '@/i18n/navigation';
import { registerAction } from '@/lib/server/auth-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readSignupIntent } from '@/lib/server/signup-intent';
import { readProviderEntry } from '@/lib/server/provider-entry';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; intent?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const tJoin = await getTranslations('Join');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;

  const intentFromQuery = signupIntentSchema.safeParse(query.intent);
  const intent = intentFromQuery.success ? intentFromQuery.data : await readSignupIntent();
  if (!intent) {
    await redirectLocalized('/join');
    throw new Error('Signup intent required.');
  }

  if (intent === 'provider') {
    const providerEntry = await readProviderEntry();
    if (providerEntry) {
      await redirectLocalized(providerEntry.href);
    }
  }

  const isCustomer = intent === 'customer';

  return (
    <AuthShell
      area="auth"
      title={t('registerTitle')}
      lede={isCustomer ? t('registerCustomerLede') : t('registerProviderLede')}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="auth-notice" role="status">
        {isCustomer ? tJoin('customerSelected') : tJoin('providerSelected')}{' '}
        <Link href="/join" className="text-link">{tJoin('changePath')}</Link>
      </p>
      <form action={registerAction} className="auth-form">
        <input type="hidden" name="intent" value={intent} />
        <FormField
          id="name"
          label={tCommon('name')}
          required
          hint={t('nameHint')}
          inputProps={{
            name: 'name',
            minLength: 2,
            maxLength: 80,
            autoComplete: 'name',
            placeholder: t('namePlaceholder')
          }}
        />
        <FormField
          id="email"
          label={tCommon('email')}
          required
          hint={t('emailHint')}
          inputProps={{
            name: 'email',
            type: 'email',
            maxLength: 254,
            autoComplete: 'email',
            placeholder: t('emailPlaceholder')
          }}
        />
        <PasswordField
          id="password"
          name="password"
          label={tCommon('password')}
          autoComplete="new-password"
          minLength={12}
          hint={t('passwordHint')}
          placeholder={t('newPasswordPlaceholder')}
        />
        <PasswordField
          id="confirmPassword"
          name="confirmPassword"
          label={t('confirmPassword')}
          autoComplete="new-password"
          minLength={12}
          placeholder={t('confirmPasswordPlaceholder')}
        />
        <div className="auth-actions auth-actions-stack">
          <SubmitButton
            className="primary auth-submit"
            pendingLabel={locale === 'ar' ? 'جارٍ إنشاء الحساب…' : 'Creating account…'}
          >
            {tCommon('createAccount')}
          </SubmitButton>
        </div>
      </form>
      {getGoogleClientId() ? (
        <GoogleSignIn locale={locale} variant="signup" intent={isCustomer ? 'customer' : 'provider'} />
      ) : null}
      <p className="auth-switch">
        {t('haveAccount')}{' '}
        <Link href="/login" className="text-link">{tCommon('signIn')}</Link>
      </p>
    </AuthShell>
  );
}
