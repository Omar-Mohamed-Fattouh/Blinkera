import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { readAuthEnvironment } from '@blinkera/config/env';
import { invitationIdSchema } from '@blinkera/contracts/auth';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { acceptInvitationAction } from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function InvitationPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; invitationId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ locale, invitationId }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const t = await getTranslations('Org');
  const tCommon = await getTranslations('Common');
  const parsedId = invitationIdSchema.safeParse(invitationId);
  if (!parsedId.success) {
    return (
      <AuthShell area="hub" title={t('invitationTitle')} lede={t('invitationInvalid')}>
        <ToastMessage kind="error">{t('checkLink')}</ToastMessage>
      </AuthShell>
    );
  }

  const returnPath = `/organizations/invitations/${parsedId.data}`;
  if (readAuthEnvironment(process.env).status !== 'configured') {
    return (
      <AuthShell area="hub" title={t('invitationTitle')} lede={t('authUnconfigured')}>
        <p className="notice">{t('authUnconfigured')}</p>
      </AuthShell>
    );
  }

  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>> = null;
  try {
    session = await getAuth().api.getSession({ headers: await headers() });
  } catch (error) {
    logServerError('invitation.session_unavailable', parsedId.data, error);
    return (
      <AuthShell area="hub" title={t('invitationTitle')} lede={t('serviceUnavailable')}>
        <ToastMessage kind="error">{t('connectionHint')}</ToastMessage>
      </AuthShell>
    );
  }
  if (!session) {
    return (
      <AuthShell area="hub" title={t('invitationTitle')} lede={t('invitationSignInLede')}>
        <p><Link href={`/login?next=${encodeURIComponent(returnPath)}`}>{tCommon('signIn')}</Link></p>
        <p><Link href="/register">{tCommon('createAccount')}</Link></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="hub" title={t('acceptInvitation')} lede={t('invitationAcceptLede')}>
      <FormMessage error={query.error} />
      <p>{t('signedInAs', { email: session.user.email })}</p>
      {session.user.emailVerified ? (
        <form action={acceptInvitationAction}>
          <input type="hidden" name="invitationId" value={parsedId.data} />
          <div className="actions">
            <button className="primary" type="submit">{t('acceptInvitation')}</button>
          </div>
        </form>
      ) : (
        <p className="notice">{t('verifyBeforeAccept')}</p>
      )}
    </AuthShell>
  );
}

export const generateMetadata = pageMetadata('/organizations/invitations/[invitationId]');
