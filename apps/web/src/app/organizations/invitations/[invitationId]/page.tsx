import { headers } from 'next/headers';
import { readAuthEnvironment } from '@blinkera/config/env';
import { invitationIdSchema } from '@blinkera/contracts/auth';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { acceptInvitationAction } from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function InvitationPage({
  params,
  searchParams
}: {
  params: Promise<{ invitationId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ invitationId }, query] = await Promise.all([params, searchParams]);
  const parsedId = invitationIdSchema.safeParse(invitationId);
  if (!parsedId.success) {
    return (
      <AuthShell area="hub" title="Invitation" lede="This invitation link is not valid.">
        <p className="error" role="alert">Check the link and try again.</p>
      </AuthShell>
    );
  }

  const returnPath = `/organizations/invitations/${parsedId.data}`;
  if (readAuthEnvironment(process.env).status !== 'configured') {
    return (
      <AuthShell area="hub" title="Invitation" lede="Account access is not configured in this environment.">
        <p className="notice">Invitations cannot be accepted until authentication is configured.</p>
      </AuthShell>
    );
  }

  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>> = null;
  try {
    session = await getAuth().api.getSession({ headers: await headers() });
  } catch (error) {
    logServerError('invitation.session_unavailable', parsedId.data, error);
    return (
      <AuthShell area="hub" title="Invitation" lede="The account service could not be reached.">
        <p className="error" role="alert">Check the database connection and try again.</p>
      </AuthShell>
    );
  }
  if (!session) {
    return (
      <AuthShell area="hub"
        title="Invitation"
        lede="Sign in with the invited email address before accepting. The invitation is not confirmed until you do."
      >
        <p><a href={`/login?next=${encodeURIComponent(returnPath)}`}>Sign in</a></p>
        <p><a href="/register">Create an account</a></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="hub"
      title="Accept invitation"
      lede="Acceptance checks that your verified email matches the invitation. Another customer's organization is not opened by this link."
    >
      <FormMessage error={query.error} />
      <p>Signed in as {session.user.email}.</p>
      {session.user.emailVerified ? (
        <form action={acceptInvitationAction}>
          <input type="hidden" name="invitationId" value={parsedId.data} />
          <div className="actions">
            <button className="primary" type="submit">Accept invitation</button>
          </div>
        </form>
      ) : (
        <p className="notice">Verify your email before accepting an invitation.</p>
      )}
    </AuthShell>
  );
}
