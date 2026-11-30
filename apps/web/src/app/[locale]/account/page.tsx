import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { devEmailOutboxEnabled, parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOrganizationMembers, listUserOrganizations } from '@blinkera/database/access';
import { roleAllows } from '@blinkera/domain/authorization';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import {
  workspaceHomeForKind,
  workspaceLabelForKind
} from '@/components/workspace';
import { Link } from '@/i18n/navigation';
import {
  inviteMemberAction,
  setActiveOrganizationAction,
  signOutAction
} from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';
import { redirectLocalized } from '@/lib/server/locale-redirect';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AccountPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Hub');
  const tCommon = await getTranslations('Common');
  const tWorkspace = await getTranslations('Workspace');
  const query = await searchParams;

  if (readAuthEnvironment(process.env).status !== 'configured') {
    return (
      <AuthShell area="hub" title={t('title')} lede={t('unconfigured')}>
        <p className="notice">{t('unconfigured')}</p>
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
      <AuthShell area="hub" title={t('title')} lede={t('unavailable')}>
        <p className="error" role="alert">{t('unavailable')}</p>
      </AuthShell>
    );
  }

  if (!session) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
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
    <AuthShell area="hub" wide title={t('title')} lede={t('lede')}>
      <FormMessage error={query.error} notice={query.notice} />

      <ul className="summary-list">
        <li><strong>{t('signedInAs')}:</strong> {session.user.name} ({session.user.email})</li>
        <li>
          <strong>{t('emailStatus')}:</strong>{' '}
          {session.user.emailVerified ? t('verified') : t('notVerified')}
        </li>
        <li>
          <strong>{t('activeOrganization')}:</strong>{' '}
          {activeOrganization
            ? `${activeOrganization.name} · ${tWorkspace(workspaceLabelForKind(activeOrganization.kind))}`
            : t('noneSelected')}
        </li>
      </ul>

      {organizationsUnavailable ? (
        <p className="error" role="alert">{t('orgsUnavailable')}</p>
      ) : null}

      <h2>{t('customerHeading')}</h2>
      <p className="notice">{t('customerHint')}</p>
      {customerOrgs.length === 0 ? (
        <p className="muted">{t('noCustomer')}</p>
      ) : (
        <div className="workspace-grid">
          {customerOrgs.map((org) => (
            <div key={org.id} className="workspace-card">
              <strong>{org.name}</strong>
              <span className="muted">{org.slug}</span>
              {org.id === activeOrganization?.id ? (
                <Link className="button primary" href="/projects">{t('openProjects')}</Link>
              ) : (
                <form action={setActiveOrganizationAction}>
                  <input type="hidden" name="organizationId" value={org.id} />
                  <input type="hidden" name="next" value={workspaceHomeForKind('customer')} />
                  <button className="primary" type="submit">{t('enterCustomer')}</button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>{t('providerHeading')}</h2>
      <p className="notice">{t('providerHint')}</p>
      {providerOrgs.length === 0 ? (
        <p className="muted">{t('noProvider')}</p>
      ) : (
        <div className="workspace-grid">
          {providerOrgs.map((org) => (
            <div key={org.id} className="workspace-card">
              <strong>{org.name}</strong>
              <span className="muted">{org.slug}</span>
              {org.id === activeOrganization?.id ? (
                <Link className="button primary" href="/opportunities">{t('openOpportunities')}</Link>
              ) : (
                <form action={setActiveOrganizationAction}>
                  <input type="hidden" name="organizationId" value={org.id} />
                  <input type="hidden" name="next" value={workspaceHomeForKind('provider')} />
                  <button className="primary" type="submit">{t('enterProvider')}</button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>{t('opsHeading')}</h2>
      <p className="notice">{t('opsHint')}</p>
      {platformOrgs.length === 0 ? (
        <p className="muted">{t('noOps')}</p>
      ) : (
        <div className="workspace-grid">
          {platformOrgs.map((org) => (
            <div key={org.id} className="workspace-card">
              <strong>{org.name}</strong>
              <span className="muted">{t('staffMembership')} · {org.role}</span>
              <Link className="button primary" href="/admin">{t('openOps')}</Link>
            </div>
          ))}
        </div>
      )}

      {session.user.emailVerified ? (
        <p className="mt-6">
          <Link className="text-link" href="/organizations/new">{t('createOrg')}</Link>
        </p>
      ) : (
        <p className="notice">{t('verifyFirst')}</p>
      )}

      {activeOrganization && members.length > 0 ? (
        <>
          <h2>{t('membersHeading')}</h2>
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
          <h2>{t('inviteHeading')}</h2>
          <form action={inviteMemberAction} className="stack-form">
            <label>
              {tCommon('email')}
              <input name="email" type="email" required maxLength={254} />
            </label>
            <label>
              {t('role')}
              <select name="role" defaultValue="member">
                <option value="member">{t('member')}</option>
                <option value="admin">{t('admin')}</option>
              </select>
            </label>
            <div className="actions">
              <button className="primary" type="submit">{t('createInvitation')}</button>
            </div>
          </form>
        </>
      ) : null}

      {devEmailOutboxEnabled(process.env) ? (
        <p className="notice">
          {t('outboxNotice')}{' '}
          <Link href="/dev/email">{tCommon('continue')}</Link>
        </p>
      ) : null}

      <div className="actions mt-6">
        <Link className="button ghost" href="/account/password">{t('resetPassword')}</Link>
        <form action={signOutAction}>
          <button className="ghost" type="submit">{tCommon('signOut')}</button>
        </form>
      </div>
    </AuthShell>
  );
}
