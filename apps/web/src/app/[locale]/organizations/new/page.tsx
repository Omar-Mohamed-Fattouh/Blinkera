import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { readAuthEnvironment } from '@blinkera/config/env';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { createOrganizationAction } from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { redirectLocalized } from '@/lib/server/locale-redirect';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NewOrganizationPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Org');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;

  if (readAuthEnvironment(process.env).status !== 'configured') {
    await redirectLocalized('/account');
  }

  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    await redirectLocalized('/login');
    throw new Error('Expected authenticated session.');
  }
  if (!session.user.emailVerified) {
    await redirectLocalized('/account');
    throw new Error('Expected verified email.');
  }

  return (
    <AuthShell area="hub" title={t('createTitle')} lede={t('createLede')}>
      <FormMessage error={query.error} />
      <form action={createOrganizationAction} className="stack-form">
        <fieldset className="choice-set">
          <legend>{t('typeLegend')}</legend>
          <label className="choice">
            <input type="radio" name="kind" value="customer" defaultChecked />
            <span>
              <strong>{t('customerType')}</strong>
              <span className="muted">{t('customerTypeHint')}</span>
            </span>
          </label>
          <label className="choice">
            <input type="radio" name="kind" value="provider" />
            <span>
              <strong>{t('providerType')}</strong>
              <span className="muted">{t('providerTypeHint')}</span>
            </span>
          </label>
        </fieldset>
        <label>
          {t('orgName')}
          <input name="name" required minLength={2} maxLength={80} placeholder="Northwind Atelier" />
        </label>
        <label>
          {t('slug')}
          <input
            name="slug"
            required
            minLength={3}
            maxLength={48}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            placeholder="northwind-atelier"
          />
        </label>
        <p className="notice">{t('slugHint')}</p>
        <div className="actions">
          <button className="primary" type="submit">{t('createAndOpen')}</button>
          <Link className="button ghost" href="/account">{tCommon('cancel')}</Link>
        </div>
      </form>
    </AuthShell>
  );
}
