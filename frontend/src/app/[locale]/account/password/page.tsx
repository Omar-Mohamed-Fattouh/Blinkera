import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { requestPasswordResetAction } from '@/lib/server/auth-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export const dynamic = 'force-dynamic';

export default async function PasswordResetRequestPage({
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
  const identity = await readDashboardIdentity();

  const form = (
    <>
      <FormMessage error={query.error} notice={query.notice} />
      <form action={requestPasswordResetAction} className={identity ? 'journey-form dash-panel' : 'auth-form'}>
        <div className="field">
          <label htmlFor="email">{tCommon('email')}</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            defaultValue={identity?.userEmail}
          />
        </div>
        <div className={identity ? 'actions' : 'auth-actions auth-actions-stack'}>
          <button className={identity ? 'primary' : 'primary auth-submit'} type="submit">
            {t('sendReset')}
          </button>
        </div>
      </form>
      <p className={identity ? 'muted mt-4' : 'auth-notice'}>{t('passwordOtpHint')}</p>
    </>
  );

  if (!identity) {
    return (
      <AuthShell area="auth" title={t('passwordTitle')} lede={t('passwordLede')}>
        {form}
        <p className="auth-switch">
          <Link href="/login" className="text-link">{t('returnToSignIn')}</Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <DashboardShell
      area="hub"
      title={t('passwordTitle')}
      lede={t('passwordLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      {form}
      <div className="dash-action-buttons mt-6">
        <Link href="/account" className="button ghost">{tCommon('openHub')}</Link>
      </div>
    </DashboardShell>
  );
}
