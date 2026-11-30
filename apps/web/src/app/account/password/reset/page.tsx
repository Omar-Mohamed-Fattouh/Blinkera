import { AuthShell, FormMessage } from '@/components/AuthShell';
import { resetPasswordAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function PasswordResetPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; token?: string }>;
}) {
  const params = await searchParams;
  const token = params.token ?? '';

  return (
    <AuthShell area="auth"
      title="Choose a new password"
      lede="The reset token is valid for a single use and expires after 30 minutes."
    >
      <FormMessage error={params.error} />
      {token ? (
        <form action={resetPasswordAction}>
          <input type="hidden" name="token" value={token} />
          <div className="field">
            <label htmlFor="password">New password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
          </div>
          <div className="field">
            <label htmlFor="confirmPassword">Confirm new password</label>
            <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
          </div>
          <div className="actions">
            <button className="primary" type="submit">Update password</button>
          </div>
        </form>
      ) : (
        <p className="error" role="alert">This reset link does not include a token.</p>
      )}
    </AuthShell>
  );
}
