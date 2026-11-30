import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { devEmailOutboxEnabled } from '@blinkera/config/env';

export const dynamic = 'force-dynamic';

export default async function CheckEmailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ delivery?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const query = await searchParams;
  const outbox = query.delivery === 'outbox' && devEmailOutboxEnabled(process.env);

  return (
    <AuthShell area="auth" title={t('checkEmailTitle')} lede={t('checkEmailLede')}>
      {outbox ? (
        <p className="notice">
          {t('checkEmailLocal')}{' '}
          <Link href="/dev/email">{t('openOutbox')}</Link>.
        </p>
      ) : (
        <p className="notice">{t('checkEmailRemote')}</p>
      )}
      <p><Link href="/login">{t('returnToSignIn')}</Link></p>
    </AuthShell>
  );
}
