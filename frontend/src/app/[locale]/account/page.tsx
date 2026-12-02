import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { inviteRolesForOrganizationKind } from '@blinkera/contracts/auth';
import { countUnreadNotifications } from '@blinkera/database/notifications';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { resolvePlatformStaffNavMode, roleAllows } from '@blinkera/domain/authorization';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { inviteMemberAction, setActiveOrganizationAction, signOutAction } from '@/lib/server/auth-actions';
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
        <section className="dash-action-banner is-warn">
          <div>
            <p className="dash-action-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-action-title">{t('verifyFirstTitle')}</h2>
            <p className="dash-action-copy">{t('verifyFirstSimple')}</p>
          </div>
        </section>
      ) : null}

      {canCreateOrg && organizations.length === 0 ? (
        <section className="dash-action-banner">
          <div>
            <p className="dash-action-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-action-title">
              {preferredKind === 'provider' ? t('createProviderBigTitle') : t('createCompanyBigTitle')}
            </h2>
            <p className="dash-action-copy">
              {preferredKind === 'provider' ? t('createProviderBigCopy') : t('createCompanyBigCopy')}
            </p>
          </div>
          <Link className="button primary" href={organizationPathForIntent(preferredKind)}>
            {preferredKind === 'provider' ? t('createProviderBigCta') : t('createCompanyBigCta')}
          </Link>
        </section>
      ) : null}

      {customerOrgs.length > 0 ? (
        <section className="dash-panel">
          <h2 className="dash-panel-title">{t('buyerWorkspaceTitle')}</h2>
          <p className="dash-panel-copy">{t('buyerWorkspaceCopy')}</p>
          <ul className="dash-member-list">
            {customerOrgs.map((org) => (
              <li key={org.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <strong>{org.name}</strong>
                    <span>{org.slug}</span>
                  </div>
                  <form action={setActiveOrganizationAction}>
                    <input type="hidden" name="organizationId" value={org.id} />
                    <input type="hidden" name="next" value="/projects" />
                    <button className="primary" type="submit">{t('enterBuyer')}</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {providerOrgs.length > 0 ? (
        <section className="dash-panel">
          <h2 className="dash-panel-title">{t('providerWorkspaceTitle')}</h2>
          <p className="dash-panel-copy">{t('providerWorkspaceCopy')}</p>
          <ul className="dash-member-list">
            {providerOrgs.map((org) => (
              <li key={org.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <strong>{org.name}</strong>
                    <span>{org.slug}</span>
                  </div>
                  <form action={setActiveOrganizationAction}>
                    <input type="hidden" name="organizationId" value={org.id} />
                    <input type="hidden" name="next" value="/opportunities" />
                    <button className="primary" type="submit">{t('enterProvider')}</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {platformOrgs.length > 0 ? (
        <section className="dash-panel">
          <h2 className="dash-panel-title">{t('opsWorkspaceTitle')}</h2>
          <p className="dash-panel-copy">{t('opsWorkspaceCopy')}</p>
          <ul className="dash-member-list">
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
                <li key={org.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <strong>{org.name}</strong>
                      <span>{org.slug} · {org.role}</span>
                    </div>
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
