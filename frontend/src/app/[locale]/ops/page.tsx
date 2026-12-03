import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { BrandLogo } from '@/components/BrandLogo';
import { FormField } from '@/components/FormField';
import { PasswordField } from '@/components/PasswordField';
import { Link } from '@/i18n/navigation';
import { signInAction } from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const localOpsEmail = 'ops@blinkera.local';
const localOpsPassword = 'BlinkeraOpsLocal1!';

export default async function OpsPortalPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Ops');
  const tAuth = await getTranslations('Auth');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;
  const showLocalPrefill = process.env.NODE_ENV !== 'production';

  if (readAuthEnvironment(process.env).status !== 'configured') {
    return (
      <AuthShell area="ops" title={t('title')} lede={t('lede')}>
        <p className="error" role="alert">{t('unconfigured')}</p>
      </AuthShell>
    );
  }

  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>> = null;
  try {
    session = await getAuth().api.getSession({ headers: await headers() });
  } catch (error) {
    logServerError('ops.session_unavailable', 'ops', error);
  }

  if (!session) {
    return (
      <AuthShell area="ops" title={tAuth('opsSignInTitle')} lede={tAuth('opsSignInLede')}>
        <FormMessage error={query.error} notice={query.notice} />
        {showLocalPrefill ? (
          <p className="auth-notice">{t('localPrefillHint')}</p>
        ) : null}
        {showLocalPrefill ? (
          <p className="muted">
            {t('ceoSeparateHint')}{' '}
            <Link href="/login?next=%2Fblinkera-ceo" className="text-link">{t('ceoSeparateLink')}</Link>
          </p>
        ) : null}
        <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value="/ops" />
          <FormField
            id="email"
            label={tCommon('email')}
            required
            inputProps={{
              name: 'email',
              type: 'email',
              autoComplete: 'username',
              maxLength: 254,
              defaultValue: showLocalPrefill ? localOpsEmail : undefined,
              placeholder: tAuth('emailPlaceholder')
            }}
          />
          <PasswordField
            id="password"
            name="password"
            label={tCommon('password')}
            autoComplete="current-password"
            placeholder={tAuth('passwordPlaceholder')}
            defaultValue={showLocalPrefill ? localOpsPassword : undefined}
          />
          <div className="auth-actions">
            <Link className="text-link" href="/account/password">{tAuth('forgotPassword')}</Link>
            <button className="primary auth-submit" type="submit">{tCommon('signIn')}</button>
          </div>
        </form>
        <p className="auth-switch">
          {t('publicHint')}{' '}
          <Link href="/join" className="text-link">{t('publicLink')}</Link>
        </p>
      </AuthShell>
    );
  }

  if (!session.user.emailVerified) {
    return (
      <AuthShell area="ops" title={t('title')} lede={t('lede')}>
        <p className="notice">{t('verifyFirst')}</p>
        <Link href="/account" className="button primary">{t('openAccount')}</Link>
      </AuthShell>
    );
  }

  let organizations: Awaited<ReturnType<typeof listUserOrganizations>> | null = null;
  let portalError = false;
  try {
    organizations = await listUserOrganizations(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: session.user.id }
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('ops.portal_failed', 'ops', error);
    portalError = true;
  }

  if (portalError || !organizations) {
    return (
      <AuthShell area="ops" title={t('title')} lede={t('lede')}>
        <p className="error" role="alert">{t('failed')}</p>
      </AuthShell>
    );
  }

  const platform = organizations.find((org) => org.kind === 'platform');
  if (!platform) {
    return (
      <AuthShell area="ops" title={t('title')} lede={t('lede')}>
        <FormMessage error={query.error} notice={query.notice} />
        <p className="notice">{t('notLinked')}</p>
        <p className="notice">{t('notLinkedHint')}</p>
        <div className="auth-actions auth-actions-stack">
          <Link href="/account" className="button primary">{t('openAccount')}</Link>
          <Link href="/" className="button ghost">
            <BrandLogo label={tCommon('brand')} size="sm" />
          </Link>
        </div>
      </AuthShell>
    );
  }

  let activateFailed = false;
  try {
    if (session.session.activeOrganizationId !== platform.id) {
      await getAuth().api.setActiveOrganization({
        body: { organizationId: platform.id },
        headers: await headers()
      });
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('ops.portal_failed', 'ops', error);
    activateFailed = true;
  }

  if (activateFailed) {
    return (
      <AuthShell area="ops" title={t('title')} lede={t('lede')}>
        <p className="error" role="alert">{t('failed')}</p>
      </AuthShell>
    );
  }

  await redirectLocalized('/admin');
}
