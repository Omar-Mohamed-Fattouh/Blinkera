import { AuthShell, FormMessage } from '@/components/AuthShell';
import { safeInvitationPath } from '@blinkera/contracts/auth';
import { signInAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; notice?: string; next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeInvitationPath(params.next);

  return (
    <AuthShell area="auth"
      title="Sign in"
      lede="Use the email and password for your Blinkera account. Provider access is not available from this screen."
    >
      <FormMessage error={params.error} notice={params.notice} />
      <form action={signInAction}>
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
        </div>
        <div className="actions">
          <a className="text-link" href="/account/password">Forgot password</a>
          <button className="primary" type="submit">Sign in</button>
        </div>
      </form>
    </AuthShell>
  );
}
