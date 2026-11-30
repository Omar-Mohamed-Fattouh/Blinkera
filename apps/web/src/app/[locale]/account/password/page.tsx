import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { devEmailOutboxEnabled } from '@blinkera/config/env';
import { requestPasswordResetAction } from '@/lib/server/auth-actions';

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

  return (
    <AuthShell area="auth" title={t('passwordTitle')} lede={t('passwordLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      <form action={requestPasswordResetAction}>
        <div className="field">
          <label htmlFor="email">{tCommon('email')}</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </div>
        <div className="actions">
          <button className="primary" type="submit">{t('sendReset')}</button>
        </div>
      </form>
      {devEmailOutboxEnabled(process.env) ? (
        <p className="notice">
          {t('localOutboxHint')}{' '}
          <Link href="/dev/email">{t('openOutbox')}</Link>.
        </p>
      ) : null}
    </AuthShell>
  );
}
