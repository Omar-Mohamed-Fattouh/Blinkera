import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { inviteRolesForOrganizationKind } from '@blinkera/contracts/auth';
import { countUnreadNotifications } from '@blinkera/database/notifications';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { listOrganizationMembers } from '@blinkera/database/membership';
import { resolvePlatformStaffNavMode, roleAllows } from '@blinkera/domain/authorization';
import { isOrganizationOwnerRole } from '@blinkera/domain/membership';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  inviteMemberAction,
  removeOrganizationMemberAction,
  setActiveOrganizationAction,
  signOutAction,
  transferOrganizationOwnershipAction
} from '@/lib/server/auth-actions';
import { getAuth } from '@/lib/server/auth';
import { logServerError } from '@/lib/server/logger';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { organizationPathForIntent, readSignupIntent } from '@/lib/server/signup-intent';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type HubOrg = {
  id: string;
  name: string;
  slug: string;
  kind: string;
  role: string;
};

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
  const query = await searchParams;

  if (readAuthEnvironment(process.env).status !== 'configured') {
    await redirectLocalized('/login');
    throw new Error('Auth unconfigured.');
  }

  const requestHeaders = await headers();
  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>>;
  try {
    session = await getAuth().api.getSession({ headers: requestHeaders });
  } catch (error) {
    logServerError('account.session_unavailable', 'account', error);
    await redirectLocalized('/login');
    throw new Error('Session unavailable.');
  }

  if (!session) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const intent = await readSignupIntent();

  let organizations: HubOrg[] = [];
  let organizationsUnavailable = false;
  let unreadNotificationCount = 0;
  try {
    organizations = await listUserOrganizations(database, { userId: session.user.id });
  } catch {
    organizationsUnavailable = true;
  }

  try {
    unreadNotificationCount = await countUnreadNotifications(database, { userId: session.user.id });
  } catch {
    unreadNotificationCount = 0;
  }

  const activeOrganization = organizations.find((item) => item.id === session.session.activeOrganizationId) ?? null;
  const customerOrgs = organizations.filter((org) => org.kind === 'customer');
  const providerOrgs = organizations.filter((org) => org.kind === 'provider');
  const platformOrgs = organizations.filter((org) => org.kind === 'platform');
  const canCreateOrg = session.user.emailVerified;
  const canInviteMembers = Boolean(
    activeOrganization && roleAllows(activeOrganization.role, 'member:invite')
  );
  const inviteRoles = inviteRolesForOrganizationKind(activeOrganization?.kind);
  const firstName = session.user.name.split(' ')[0] || session.user.name;
  const preferredKind = intent ?? (providerOrgs.length > 0 && customerOrgs.length === 0 ? 'provider' : 'customer');

  let orgMembers: Awaited<ReturnType<typeof listOrganizationMembers>>['members'] = [];
  let ownerCount = 0;
  let canManageMembers = false;
  if (activeOrganization) {
    try {
      const listed = await listOrganizationMembers(database, {
        userId: session.user.id,
        organizationId: activeOrganization.id
      });
      if (listed.status === 'ok') {
        orgMembers = listed.members;
        ownerCount = listed.ownerCount;
        canManageMembers = listed.canManageMembers;
      }
    } catch {
      orgMembers = [];
    }
  }
  const actorIsOwner = Boolean(
    activeOrganization && isOrganizationOwnerRole(activeOrganization.role)
  );

  if (canCreateOrg && organizations.length === 0 && intent) {
    await redirectLocalized(organizationPathForIntent(intent));
  }

  const shellArea =
    activeOrganization?.kind === 'platform'
      ? 'ops'
      : activeOrganization?.kind === 'provider'
        ? 'provider'
        : activeOrganization?.kind === 'customer'
          ? 'customer'
          : 'hub';
  const staffMode =
    activeOrganization?.kind === 'platform'
      ? resolvePlatformStaffNavMode(activeOrganization.role)
      : undefined;

  return (
    <DashboardShell
      area={shellArea}
      staffMode={staffMode}
      title={t('welcomeTitle', { name: firstName })}
      lede={t('ledeSeparated')}
      userName={session.user.name}
      userEmail={session.user.email}
      organizationName={activeOrganization?.name ?? null}
      unreadNotificationCount={unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      {organizationsUnavailable ? (
        <p className="error auth-alert" role="alert">{t('orgsUnavailable')}</p>
      ) : null}

      {!canCreateOrg ? (
        <section className="dash-next-strip is-warn">
          <div>
            <p className="dash-next-strip-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-next-strip-title">{t('verifyFirstTitle')}</h2>
            <p className="dash-next-strip-copy">{t('verifyFirstSimple')}</p>
          </div>
          <div className="dash-feed-actions">
            <Link
              className="button primary"
              href={`/account/verify-email?email=${encodeURIComponent(session.user.email)}`}
            >
              {t('enterVerifyCode')}
            </Link>
          </div>
        </section>
      ) : null}

      {canCreateOrg && platformOrgs.length > 0 ? (
        <section className="dash-next-strip">
          <div>
            <p className="dash-next-strip-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-next-strip-title">{t('platformHomeTitle')}</h2>
            <p className="dash-next-strip-copy">{t('platformHomeCopy')}</p>
          </div>
          <div className="dash-feed-actions">
            <Link className="button primary" href="/platform">
              {t('platformHomeCta')}
            </Link>
          </div>
        </section>
      ) : null}

      {canCreateOrg && organizations.length === 0 ? (
        <section className="dash-next-strip">
          <div>
            <p className="dash-next-strip-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-next-strip-title">
              {preferredKind === 'provider' ? t('createProviderBigTitle') : t('createCompanyBigTitle')}
            </h2>
            <p className="dash-next-strip-copy">
              {preferredKind === 'provider' ? t('createProviderBigCopy') : t('createCompanyBigCopy')}
            </p>
          </div>
          <div className="dash-feed-actions">
            <Link className="button primary" href={organizationPathForIntent(preferredKind)}>
              {preferredKind === 'provider' ? t('createProviderBigCta') : t('createCompanyBigCta')}
            </Link>
          </div>
        </section>
      ) : null}

      {customerOrgs.length > 0 || providerOrgs.length > 0 || platformOrgs.length > 0 ? (
        <section className="dash-section">
          <div className="dash-section-head">
            <h2>{t('choosePath')}</h2>
            <p>{t('choosePathHint')}</p>
          </div>
          <ul className="dash-feed">
            {customerOrgs.map((org) => (
              <li key={org.id} className="dash-feed-item">
                <div>
                  <span className="dash-status is-ok">{t('buyerWorkspaceTitle')}</span>
                  <h3 className="dash-feed-title">{org.name}</h3>
                  <p className="dash-feed-meta">
                    <span>{org.slug}</span>
                    <span>{t('buyerWorkspaceCopy')}</span>
                  </p>
                </div>
                <div className="dash-feed-actions">
                  <form action={setActiveOrganizationAction}>
                    <input type="hidden" name="organizationId" value={org.id} />
                    <input type="hidden" name="next" value="/projects" />
                    <button className="primary" type="submit">{t('enterBuyer')}</button>
                  </form>
                </div>
              </li>
            ))}
            {providerOrgs.map((org) => (
              <li key={org.id} className="dash-feed-item">
                <div>
                  <span className="dash-status is-ok">{t('providerWorkspaceTitle')}</span>
                  <h3 className="dash-feed-title">{org.name}</h3>
                  <p className="dash-feed-meta">
                    <span>{org.slug}</span>
                    <span>{t('providerWorkspaceCopy')}</span>
                  </p>
                </div>
                <div className="dash-feed-actions">
                  <form action={setActiveOrganizationAction}>
                    <input type="hidden" name="organizationId" value={org.id} />
                    <input type="hidden" name="next" value="/opportunities" />
                    <button className="primary" type="submit">{t('enterProvider')}</button>
                  </form>
                </div>
              </li>
            ))}
            {platformOrgs.map((org) => {
              const mode = resolvePlatformStaffNavMode(org.role);
              const nextPath =
                mode === 'finance'
                  ? '/finance'
                  : mode === 'support'
                    ? '/ops/inbox'
                    : mode === 'ceo'
                      ? '/blinkera-ceo'
                      : '/admin';
              const enterLabel =
                mode === 'finance'
                  ? t('enterFinance')
                  : mode === 'support'
                    ? t('enterSupport')
                    : mode === 'ceo'
                      ? t('enterCeo')
                      : t('enterOps');
              return (
                <li key={org.id} className="dash-feed-item">
                  <div>
                    <span className="dash-status is-neutral">{t('opsWorkspaceTitle')}</span>
                    <h3 className="dash-feed-title">{org.name}</h3>
                    <p className="dash-feed-meta">
                      <span>{org.slug}</span>
                      <span>{org.role}</span>
                    </p>
                  </div>
                  <div className="dash-feed-actions">
                    <form action={setActiveOrganizationAction}>
                      <input type="hidden" name="organizationId" value={org.id} />
                      <input type="hidden" name="next" value={nextPath} />
                      <button className="primary" type="submit">{enterLabel}</button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {activeOrganization && orgMembers.length > 0 ? (
        <section className="dash-panel">
          <h2 className="dash-panel-title">{t('membersHeading')}</h2>
          <p className="dash-panel-copy">{t('membersCopy')}</p>
          <ul className="dash-feed">
            {orgMembers.map((row) => {
              const isSelf = row.userId === session.user.id;
              const targetIsOwner = isOrganizationOwnerRole(row.role);
              const canRemoveThis = canManageMembers
                && !(targetIsOwner && ownerCount <= 1)
                && (!targetIsOwner || actorIsOwner);
              const canTransferToThis = actorIsOwner && !targetIsOwner && !isSelf;
              return (
                <li key={row.memberId} className="dash-feed-item">
                  <div>
                    <h3 className="dash-feed-title">
                      {row.name}
                      {isSelf ? ` · ${t('youLabel')}` : ''}
                    </h3>
                    <p className="dash-feed-meta">
                      <span>{row.email}</span>
                      <span>{row.role}</span>
                    </p>
                  </div>
                  <div className="dash-feed-actions">
                    {canTransferToThis ? (
                      <form action={transferOrganizationOwnershipAction}>
                        <input type="hidden" name="memberId" value={row.memberId} />
                        <button className="ghost" type="submit">{t('transferOwnership')}</button>
                      </form>
                    ) : null}
                    {canRemoveThis ? (
                      <form action={removeOrganizationMemberAction}>
                        <input type="hidden" name="memberId" value={row.memberId} />
                        <button className="ghost" type="submit">{t('removeMember')}</button>
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {canInviteMembers && activeOrganization ? (
        <section className="dash-panel">
          <h2 className="dash-panel-title">{t('inviteHeading')}</h2>
          <p className="dash-panel-copy">
            {activeOrganization.kind === 'platform' ? t('invitePlatformCopy') : t('inviteTenantCopy')}
          </p>
          <p className="muted">
            {t('inviteActiveOrg', {
              name: activeOrganization.name,
              role: activeOrganization.role === 'owner'
                ? t('roleOwner')
                : activeOrganization.role === 'admin'
                  ? t('roleAdmin')
                  : activeOrganization.role === 'member'
                    ? t('roleMember')
                    : activeOrganization.role
            })}
          </p>
          <form action={inviteMemberAction} className="journey-form dash-invite-form mt-4">
            <div className="field">
              <label htmlFor="inviteEmail">{tCommon('email')}</label>
              <input
                id="inviteEmail"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder={t('inviteEmailPlaceholder')}
              />
            </div>
            <div className="field">
              <label htmlFor="inviteRole">{t('role')}</label>
              <select id="inviteRole" name="role" defaultValue={inviteRoles.includes('member') ? 'member' : inviteRoles[0]}>
                {inviteRoles.map((role) => (
                  <option key={role} value={role}>
                    {t(`inviteRole.${role}`)}
                  </option>
                ))}
              </select>
            </div>
            <button className="primary" type="submit">{t('createInvitation')}</button>
          </form>
          <p className="muted mt-3">{t('inviteDeliveryHint')}</p>
        </section>
      ) : null}

      <details className="dash-advanced">
        <summary>{t('advancedToggle')}</summary>
        <div className="dash-advanced-body">
          <p>{t('advancedCopySeparated')}</p>
          <div className="dash-action-buttons">
            {canCreateOrg && !intent ? (
              <>
                <Link className="button ghost" href="/organizations/new?kind=customer">
                  {t('createCompanyBigCta')}
                </Link>
                <Link className="button ghost" href="/organizations/new?kind=provider">
                  {t('startAsProvider')}
                </Link>
              </>
            ) : null}
            <Link className="button ghost" href="/ops">{t('opsPortalLink')}</Link>
            <Link className="button ghost" href="/account/password">{t('resetPassword')}</Link>
          </div>
        </div>
      </details>

      <footer className="dash-footer">
        <p>{t('dashboardFooterSeparated')}</p>
        <div className="dash-footer-actions">
          <form action={signOutAction}>
            <button className="ghost" type="submit">{tCommon('signOut')}</button>
          </form>
        </div>
      </footer>
    </DashboardShell>
  );
}
