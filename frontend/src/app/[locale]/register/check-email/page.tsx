import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function CheckEmailPage({
  params
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ delivery?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');

  return (
    <AuthShell area="auth" panel="register" title={t('checkEmailTitle')} lede={t('checkEmailLede')}>
      <p className="auth-notice">{t('checkEmailRemote')}</p>
      <div className="auth-actions auth-actions-stack">
        <Link href="/login" className="button primary auth-submit">{t('returnToSignIn')}</Link>
      </div>
    </AuthShell>
  );
}
