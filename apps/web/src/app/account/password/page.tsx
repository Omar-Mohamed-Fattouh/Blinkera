import { AuthShell, FormMessage } from '@/components/AuthShell';
import { devEmailOutboxEnabled } from '@blinkera/config/env';
import { requestPasswordResetAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function PasswordResetRequestPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const params = await searchParams;

  return (
    <AuthShell area="auth"
      title="Reset password"
      lede="If the account exists, a reset message is created. The response is the same when it does not."
    >
      <FormMessage error={params.error} notice={params.notice} />
      <form action={requestPasswordResetAction}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </div>
        <div className="actions">
          <button className="primary" type="submit">Create reset message</button>
        </div>
      </form>
      {devEmailOutboxEnabled(process.env) ? (
        <p className="notice">Local delivery is visible in the <a href="/dev/email">development outbox</a>.</p>
      ) : null}
    </AuthShell>
  );
}
