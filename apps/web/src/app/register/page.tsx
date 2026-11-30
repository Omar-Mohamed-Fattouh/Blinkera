import { AuthShell, FormMessage } from '@/components/AuthShell';
import { registerAction } from '@/lib/server/auth-actions';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <AuthShell area="auth"
      title="Create an account"
      lede="Registration creates your user account. It does not publish a request or create a provider profile."
    >
      <FormMessage error={params.error} />
      <form action={registerAction}>
        <div className="field">
          <label htmlFor="name">Name</label>
          <input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
        </div>
        <div className="field">
          <label htmlFor="confirmPassword">Confirm password</label>
          <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
        </div>
        <p className="notice">Use at least 12 characters. Email verification is required before an organization can be created.</p>
        <div className="actions">
          <a className="text-link" href="/login">Already have an account</a>
          <button className="primary" type="submit">Create account</button>
        </div>
      </form>
    </AuthShell>
  );
}
