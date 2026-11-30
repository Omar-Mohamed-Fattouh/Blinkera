import { redirect } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listListedProviderProfiles } from '@blinkera/database/providers';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProvidersPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title="Providers" status={access.status} />;
  }

  let providers: Awaited<ReturnType<typeof listListedProviderProfiles>> = [];
  let unavailable = false;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    providers = await listListedProviderProfiles(database, { limit: 50 });
  } catch (error) {
    logServerError('provider.directory_failed', 'providers', error);
    unavailable = true;
  }

  return (
    <AuthShell area="marketing"
      title="Providers"
      lede="This directory shows profiles an organization chose to list. A listing is not a verification, a match, or an offer."
    >
      <FormMessage error={params.error} />
      {unavailable ? <p className="error" role="alert">The provider directory could not be loaded.</p> : null}
      {providers.length === 0 ? (
        <p className="notice">No listed provider profiles yet.</p>
      ) : (
        <ul className="summary-list">
          {providers.map((provider) => (
            <li key={provider.slug}>
              <strong>{provider.name}</strong>
              <span className="muted"> · {provider.serviceArea}</span>
              <div>{provider.summary}</div>
              <div className="muted">{provider.categories.join(', ')}</div>
              {provider.capabilities.length > 0 ? <div>{provider.capabilities.join(', ')}</div> : null}
            </li>
          ))}
        </ul>
      )}
    </AuthShell>
  );
}
