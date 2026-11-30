import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { devEmailOutboxEnabled, parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOrganizationMembers, listUserOrganizations } from '@blinkera/database/access';
import { roleAllows } from '@blinkera/domain/authorization';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import {
  workspaceHomeForKind,
  workspaceLabelForKind
} from '@/components/workspace';
import {
  inviteMemberAction,
  setActiveOrganizationAction,
  signOutAction
} from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AccountPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  if (readAuthEnvironment(process.env).status !== 'configured') {
    return (
      <AuthShell area="hub" title="Workspace hub" lede="Account access is not configured in this environment.">
        <p className="notice">Add the authentication variables from the environment template before signing in.</p>
      </AuthShell>
    );
  }

  const requestHeaders = await headers();
  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>>;
  try {
    session = await getAuth().api.getSession({ headers: requestHeaders });
  } catch (error) {
    logServerError('account.session_unavailable', 'account', error);
    return (
      <AuthShell area="hub" title="Workspace hub" lede="The account service could not be reached.">
        <p className="error" role="alert">Check the database connection and try again.</p>
      </AuthShell>
    );
  }

  if (!session) {
    redirect('/login');
  }

  let organizations: Array<{
    id: string;
    name: string;
    slug: string;
    kind: string;
    role: string;
  }> = [];
  let organizationsUnavailable = false;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    organizations = await listUserOrganizations(database, { userId: session.user.id });
  } catch {
    organizationsUnavailable = true;
  }

  const activeOrganization = organizations.find((item) => item.id === session.session.activeOrganizationId) ?? null;
  let members: Array<{ userId: string; name: string; email: string; role: string }> = [];
  let currentRole = '';
  if (activeOrganization) {
    try {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const result = await listOrganizationMembers(database, {
        userId: session.user.id,
        organizationId: activeOrganization.id
      });
      if (result.status === 'ok') {
        members = result.rows;
        currentRole = result.rows.find((row) => row.userId === session.user.id)?.role ?? '';
      }
    } catch {
      organizationsUnavailable = true;
    }
  }

  const customerOrgs = organizations.filter((org) => org.kind === 'customer');
  const providerOrgs = organizations.filter((org) => org.kind === 'provider');
  const platformOrgs = organizations.filter((org) => org.kind === 'platform');

  return (
    <AuthShell
      area="hub"
      wide
      title="Workspace hub"
      lede="Blinkera has three separate workspaces. Pick one organization and enter that workspace — do not mix customer, provider, and operations screens."
    >
      <FormMessage error={params.error} notice={params.notice} />

      <ul className="summary-list">
        <li><strong>Signed in as:</strong> {session.user.name} ({session.user.email})</li>
        <li><strong>Email:</strong> {session.user.emailVerified ? 'Verified' : 'Not verified yet'}</li>
        <li>
          <strong>Active organization:</strong>{' '}
          {activeOrganization
            ? `${activeOrganization.name} · ${workspaceLabelForKind(activeOrganization.kind)}`
            : 'None selected'}
        </li>
      </ul>

      {organizationsUnavailable ? (
        <p className="error" role="alert">Organization membership could not be loaded.</p>
      ) : null}

      <h2>1. Customer workspace</h2>
      <p className="notice">Submit and review your own projects. Providers never see this space.</p>
      {customerOrgs.length === 0 ? (
        <p className="muted">No customer organization yet.</p>
      ) : (
        <div className="workspace-grid">
          {customerOrgs.map((org) => (
            <div key={org.id} className="workspace-card">
              <strong>{org.name}</strong>
              <span className="muted">{org.slug}</span>
              {org.id === activeOrganization?.id ? (
                <a className="button primary" href="/projects">Open my projects</a>
              ) : (
                <form action={setActiveOrganizationAction}>
                  <input type="hidden" name="organizationId" value={org.id} />
                  <input type="hidden" name="next" value={workspaceHomeForKind('customer')} />
                  <button className="primary" type="submit">Enter customer workspace</button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>2. Provider workspace</h2>
      <p className="notice">See matched opportunities and submit proposals for the active provider company.</p>
      {providerOrgs.length === 0 ? (
        <p className="muted">No provider organization yet.</p>
      ) : (
        <div className="workspace-grid">
          {providerOrgs.map((org) => (
            <div key={org.id} className="workspace-card">
              <strong>{org.name}</strong>
              <span className="muted">{org.slug}</span>
              {org.id === activeOrganization?.id ? (
                <a className="button primary" href="/opportunities">Open opportunities</a>
              ) : (
                <form action={setActiveOrganizationAction}>
                  <input type="hidden" name="organizationId" value={org.id} />
                  <input type="hidden" name="next" value={workspaceHomeForKind('provider')} />
                  <button className="primary" type="submit">Enter provider workspace</button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>3. Operations</h2>
      <p className="notice">Blinkera staff only. Prepare and publish opportunities, then review proposals.</p>
      {platformOrgs.length === 0 ? (
        <p className="muted">This account is not linked to Blinkera operations.</p>
      ) : (
        <div className="workspace-grid">
          {platformOrgs.map((org) => (
            <div key={org.id} className="workspace-card">
              <strong>{org.name}</strong>
              <span className="muted">Staff membership · {org.role}</span>
              <a className="button primary" href="/admin">Open operations</a>
            </div>
          ))}
        </div>
      )}

      {session.user.emailVerified ? (
        <p className="mt-6">
          <a className="text-link" href="/organizations/new">Create a customer or provider organization</a>
        </p>
      ) : (
        <p className="notice">Verify your email before creating an organization.</p>
      )}

      {activeOrganization && members.length > 0 ? (
        <>
          <h2>Members in active organization</h2>
          <ul className="summary-list">
            {members.map((member) => (
              <li key={member.userId}>
                <strong>{member.name}</strong>
                <span className="muted"> · {member.email} · {member.role}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {roleAllows(currentRole, 'member:invite') ? (
        <>
          <h2>Invite a member</h2>
          <form action={inviteMemberAction} className="stack-form">
            <label>
              Email
              <input name="email" type="email" required maxLength={254} />
            </label>
            <label>
              Role
              <select name="role" defaultValue="member">
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <div className="actions">
              <button className="primary" type="submit">Create invitation</button>
            </div>
          </form>
        </>
      ) : null}

      {devEmailOutboxEnabled(process.env) ? (
        <p className="notice">Local account messages are in the <a href="/dev/email">development outbox</a>.</p>
      ) : null}

      <div className="actions mt-6">
        <a className="button ghost" href="/account/password">Reset password</a>
        <form action={signOutAction}>
          <button className="ghost" type="submit">Sign out</button>
        </form>
      </div>
    </AuthShell>
  );
}
