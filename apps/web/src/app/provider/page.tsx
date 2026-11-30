import { redirect, unstable_rethrow } from 'next/navigation';
import { roleAllows } from '@blinkera/domain/authorization';
import { categoryCatalog } from '@blinkera/domain/categories';
import { isProviderProfileStatus, nextProviderProfileStatuses, type ProviderProfileStatus } from '@blinkera/domain/providers';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProviderProfile } from '@blinkera/database/providers';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import { saveProviderProfileAction, transitionProviderProfileAction } from '@/lib/server/workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type ProviderResult = Awaited<ReturnType<typeof getProviderProfile>> | { status: 'unavailable' };

export default async function ProviderProfilePage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title="Provider profile" status={access.status} />;
  }

  let result: ProviderResult;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getProviderProfile(database, {
      userId: access.userId,
      organizationId: access.organizationId
    });
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.read_failed', 'provider', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <AuthShell area="provider" title="Provider profile" lede="The provider profile could not be loaded.">
        <p className="error" role="alert">Check the database connection and try again.</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="provider" title="Provider profile" lede="You do not have access to the provider profile in the active organization.">
        <p><a href="/account">Open account</a></p>
      </AuthShell>
    );
  }

  const profile = result.status === 'ok' ? result.profile : null;
  const currentStatus: ProviderProfileStatus | null = profile && isProviderProfileStatus(profile.status)
    ? profile.status
    : null;
  const canManage = roleAllows(result.role, 'provider:manage');
  const selected = new Set(result.status === 'ok' ? result.categorySlugs : []);
  const categories = result.status === 'ok' ? result.categories : [];
  const capabilities = result.status === 'ok' ? result.capabilities : [];
  const transitions = currentStatus ? nextProviderProfileStatuses(currentStatus) : [];

  return (
    <AuthShell area="provider"
      title="Provider profile"
      lede="A listed profile is visible to signed-in users. Listing is not verification, and it does not create a match or an offer."
    >
      <FormMessage error={params.error} notice={params.notice} />
      <p><strong>Directory status:</strong> {currentStatus ?? 'Not saved'}</p>
      {profile ? (
        <ul className="summary-list">
          <li><strong>Service area:</strong> {profile.serviceArea}</li>
          <li><strong>Categories:</strong> {categories.join(', ') || 'None'}</li>
          <li><strong>Capabilities:</strong> {capabilities.join(', ') || 'None'}</li>
        </ul>
      ) : (
        <p className="notice">No provider profile has been saved for the active organization.</p>
      )}

      {canManage && transitions.length > 0 ? (
        <div className="actions">
          {transitions.map((status) => (
            <form key={status} action={transitionProviderProfileAction}>
              <input type="hidden" name="status" value={status} />
              <button className="ghost" type="submit">
                {status === 'listed' ? 'List in the directory' : 'Remove from the directory'}
              </button>
            </form>
          ))}
        </div>
      ) : null}

      {canManage ? (
        <form action={saveProviderProfileAction}>
          <div className="field">
            <label htmlFor="provider-summary">Summary</label>
            <textarea id="provider-summary" name="summary" required minLength={20} maxLength={800} rows={5} defaultValue={profile?.summary ?? ''} />
          </div>
          <div className="field">
            <label htmlFor="provider-area">Service area</label>
            <input id="provider-area" name="serviceArea" required minLength={2} maxLength={160} defaultValue={profile?.serviceArea ?? ''} />
          </div>
          <fieldset className="field">
            <legend>Categories</legend>
            <div className="check-list">
              {categoryCatalog.map((category) => (
                <label key={category.slug}>
                  <input type="checkbox" name="categorySlugs" value={category.slug} defaultChecked={selected.has(category.slug)} />
                  {category.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="provider-capabilities">Capabilities <span className="muted">(comma-separated, optional)</span></label>
            <input
              id="provider-capabilities"
              name="capabilities"
              maxLength={700}
              defaultValue={capabilities.join(', ')}
            />
          </div>
          <div className="actions">
            <button className="primary" type="submit">Save draft profile</button>
          </div>
        </form>
      ) : (
        <p className="notice">Members can read this profile. An owner or admin saves and lists it.</p>
      )}
    </AuthShell>
  );
}
