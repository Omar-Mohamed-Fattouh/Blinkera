import { getTranslations, setRequestLocale } from 'next-intl/server';
import { signupIntentSchema } from '@blinkera/contracts/auth';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { selectSignupIntentAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function JoinPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; intent?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Join');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;
  const preset = signupIntentSchema.safeParse(query.intent);

  if (preset.success) {
    const isCustomer = preset.data === 'customer';
    return (
      <AuthShell
        area="auth"
        panel="join"
        title={t('title')}
        lede={isCustomer ? t('customerConfirmLede') : t('providerConfirmLede')}
      >
        <FormMessage error={query.error} notice={query.notice} />
        <form action={selectSignupIntentAction} className="auth-form">
          <input type="hidden" name="intent" value={preset.data} />
          <div className="auth-actions auth-actions-stack">
            <button className="primary auth-submit" type="submit">
              {isCustomer ? t('customerCta') : t('providerCta')}
            </button>
            <Link href="/join" className="button ghost">
              {t('chooseOther')}
            </Link>
          </div>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="auth" panel="join" title={t('title')} lede={t('lede')} wide>
      <FormMessage error={query.error} notice={query.notice} />

      <div className="join-grid">
        <form action={selectSignupIntentAction} className="join-path">
          <input type="hidden" name="intent" value="customer" />
          <p className="join-kicker">{t('customerKicker')}</p>
          <h2>{t('customerTitle')}</h2>
          <p>{t('customerBody')}</p>
          <ul>
            <li>{t('customerPoint1')}</li>
            <li>{t('customerPoint2')}</li>
            <li>{t('customerPoint3')}</li>
          </ul>
          <button className="primary" type="submit">{t('customerCta')}</button>
        </form>

        <form action={selectSignupIntentAction} className="join-path">
          <input type="hidden" name="intent" value="provider" />
          <p className="join-kicker">{t('providerKicker')}</p>
          <h2>{t('providerTitle')}</h2>
          <p>{t('providerBody')}</p>
          <ul>
            <li>{t('providerPoint1')}</li>
            <li>{t('providerPoint2')}</li>
            <li>{t('providerPoint3')}</li>
          </ul>
          <button className="primary" type="submit">{t('providerCta')}</button>
        </form>
      </div>

      <p className="auth-switch">
        {t('haveAccount')}{' '}
        <Link href="/login" className="text-link">{tCommon('signIn')}</Link>
      </p>
      <p className="auth-switch">
        {t('staffHint')}{' '}
        <Link href="/ops" className="text-link">{t('staffLink')}</Link>
      </p>
    </AuthShell>
  );
}
