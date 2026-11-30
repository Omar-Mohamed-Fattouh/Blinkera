import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { readAuthEnvironment } from '@blinkera/config/env';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { createOrganizationAction } from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NewOrganizationPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  if (readAuthEnvironment(process.env).status !== 'configured') {
    redirect('/account');
  }

  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    redirect('/login');
  }
  if (!session.user.emailVerified) {
    redirect('/account');
  }

  return (
    <AuthShell
      area="hub"
      title="Create an organization"
      lede="Choose one purpose. A customer organization owns projects. A provider organization receives opportunities. Operations orgs are created only by Blinkera staff."
    >
      <FormMessage error={params.error} />
      <form action={createOrganizationAction} className="stack-form">
        <fieldset className="choice-set">
          <legend>Organization type</legend>
          <label className="choice">
            <input type="radio" name="kind" value="customer" defaultChecked />
            <span>
              <strong>Customer</strong>
              <span className="muted"> I submit projects and receive recommendations.</span>
            </span>
          </label>
          <label className="choice">
            <input type="radio" name="kind" value="provider" />
            <span>
              <strong>Provider</strong>
              <span className="muted"> My company answers matched opportunities with proposals.</span>
            </span>
          </label>
        </fieldset>
        <label>
          Organization name
          <input name="name" required minLength={2} maxLength={80} placeholder="Northwind Atelier" />
        </label>
        <label>
          Public slug
          <input
            name="slug"
            required
            minLength={3}
            maxLength={48}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            placeholder="northwind-atelier"
          />
        </label>
        <p className="notice">You become the owner. The slug appears in links and is not a secret.</p>
        <div className="actions">
          <button className="primary" type="submit">Create and open workspace</button>
          <a className="button ghost" href="/account">Cancel</a>
        </div>
      </form>
    </AuthShell>
  );
}
