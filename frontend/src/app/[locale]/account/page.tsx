import { pageMetadata } from '@/lib/seo';
import {
  ArrowRightOnRectangleIcon,
  BuildingOffice2Icon,
  Cog6ToothIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  KeyIcon,
  PlusIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  UserGroupIcon
} from '@heroicons/react/24/outline';
import { readRequestSession } from '@/lib/server/organization-session';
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
import {
  ExecutiveCard,
  ExecutiveHero,
  StatusPill
} from '@/components/executive/ExecutiveUi';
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
import { ToastMessage } from '@/components/ToastMessage';
import { ProviderEntryCard } from '@/components/provider-ecosystem/ProviderEntryCard';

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
  searchParams: Promise<{ error?: string; notice?: string; switch?: string }>;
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

  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>>;
  try {
    session = await readRequestSession();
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

  const activeOrganization = organizations.find((item) => item.id === session.session.activeOrganizationId) ?? null;
  const customerOrgs = organizations.filter((org) => org.kind === 'customer');
  const providerOrgs = organizations.filter((org) => org.kind === 'provider');
  const platformOrgs = organizations.filter((org) => org.kind === 'platform');

  if (
    !query.switch &&
    !query.error &&
    !query.notice &&
    session.user.emailVerified &&
    !organizationsUnavailable &&
    organizations.length === 1 &&
    platformOrgs.length === 0
  ) {
    if (customerOrgs.length === 1) {
      await redirectLocalized('/projects');
      throw new Error('Redirecting to customer workspace.');
    }
    if (providerOrgs.length === 1) {
      await redirectLocalized('/provider');
      throw new Error('Redirecting to provider workspace.');
    }
  }
  try {
    unreadNotificationCount = await countUnreadNotifications(database, { userId: session.user.id });
  } catch (error) {
    logServerError('account.unread_count_failed', 'account', error);
    unreadNotificationCount = 0;
  }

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

  if (canCreateOrg && organizations.length === 0 && intent && !query.switch) {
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
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow={activeOrganization ? `${activeOrganization.name} · ${activeOrganization.role}` : (locale === 'ar' ? 'الحساب ومساحات العمل' : 'Account & Workspaces')}
        title={t('welcomeTitle', { name: firstName })}
        subtitle={t('ledeSeparated')}
        actions={
          <>
            <Link
              href="/account/profile"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <UserCircleIcon className="h-4 w-4" />
              <span>{t('navProfile')}</span>
            </Link>
            {canCreateOrg && platformOrgs.length > 0 ? (
              <Link
                href="/platform"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
              >
                <span>{t('platformHomeCta')}</span>
              </Link>
            ) : null}
          </>
        }
      />

      {organizationsUnavailable ? (
        <ToastMessage kind="error">
          {t('orgsUnavailable')}
        </ToastMessage>
      ) : null}

      {/* Email Verification Alert */}
      {!canCreateOrg ? (
        <div className="mb-6 rounded-2xl border border-amber-300/80 bg-amber-50/90 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-amber-800">{t('nextStepLabel')}</div>
            <h2 className="m-0 mt-1 text-base font-bold text-amber-950">{t('verifyFirstTitle')}</h2>
            <p className="m-0 mt-0.5 text-sm text-amber-900">{t('verifyFirstSimple')}</p>
          </div>
          <Link
            className="button primary shrink-0"
            href="/account/verify-email"
          >
            {t('enterVerifyCode')}
          </Link>
        </div>
      ) : null}

      {/* Empty Organization Onboarding Spotlight */}
      {canCreateOrg && organizations.length === 0 ? (
        <div className="mb-6 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#18442e]">{t('nextStepLabel')}</div>
            <h2 className="m-0 mt-1 text-lg font-bold text-slate-900">
              {preferredKind === 'provider' ? t('createProviderBigTitle') : t('createCompanyBigTitle')}
            </h2>
            <p className="m-0 mt-1 text-sm text-slate-600">
              {preferredKind === 'provider' ? t('createProviderBigCopy') : t('createCompanyBigCopy')}
            </p>
          </div>
          <Link className="button primary shrink-0" href={organizationPathForIntent(preferredKind)}>
            {preferredKind === 'provider' ? t('createProviderBigCta') : t('createCompanyBigCta')}
          </Link>
        </div>
      ) : null}

      <ProviderEntryCard locale={locale} />

      {/* Workspaces Switcher Grid */}
      {customerOrgs.length > 0 || providerOrgs.length > 0 || platformOrgs.length > 0 ? (
        <ExecutiveCard
          title={t('choosePath')}
          subtitle={t('choosePathHint')}
          badge={organizations.length}
          icon={<BuildingOffice2Icon className="h-5 w-5" />}
          className="mb-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {customerOrgs.map((org) => {
              const isCurrent = activeOrganization?.id === org.id;
              return (
                <div
                  key={org.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition ${
                    isCurrent
                      ? 'border-[#18442e] bg-emerald-50/40 shadow-xs'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <StatusPill label={t('buyerWorkspaceTitle')} tone="sky" />
                      {isCurrent ? <StatusPill label="Active" tone="emerald" /> : null}
                    </div>
                    <h3 className="m-0 text-base font-bold text-slate-900">{org.name}</h3>
                    <p className="mt-1 mb-0 text-xs font-mono text-slate-400">{org.slug}</p>
                    <p className="mt-2 mb-0 text-xs text-slate-600">{t('buyerWorkspaceCopy')}</p>
                  </div>
                  <form action={setActiveOrganizationAction}>
                    <input type="hidden" name="organizationId" value={org.id} />
                    <input type="hidden" name="next" value="/projects" />
                    <button className="primary w-full" type="submit">{t('enterBuyer')}</button>
                  </form>
                </div>
              );
            })}

            {providerOrgs.map((org) => {
              const isCurrent = activeOrganization?.id === org.id;
              return (
                <div
                  key={org.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition ${
                    isCurrent
                      ? 'border-[#18442e] bg-emerald-50/40 shadow-xs'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <StatusPill label={t('providerWorkspaceTitle')} tone="indigo" />
                      {isCurrent ? <StatusPill label="Active" tone="emerald" /> : null}
                    </div>
                    <h3 className="m-0 text-base font-bold text-slate-900">{org.name}</h3>
                    <p className="mt-1 mb-0 text-xs font-mono text-slate-400">{org.slug}</p>
                    <p className="mt-2 mb-0 text-xs text-slate-600">{t('providerWorkspaceCopy')}</p>
                  </div>
                  <form action={setActiveOrganizationAction}>
                    <input type="hidden" name="organizationId" value={org.id} />
                    <input type="hidden" name="next" value="/provider/workspace/overview" />
                    <button className="primary w-full" type="submit">{t('enterProvider')}</button>
                  </form>
                </div>
              );
            })}

            {platformOrgs.map((org) => {
              const isCurrent = activeOrganization?.id === org.id;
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
                <div
                  key={org.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition ${
                    isCurrent
                      ? 'border-[#18442e] bg-emerald-50/40 shadow-xs'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <StatusPill label={t('opsWorkspaceTitle')} tone="emerald" />
                      <StatusPill label={org.role} tone="slate" />
                    </div>
                    <h3 className="m-0 text-base font-bold text-slate-900">{org.name}</h3>
                    <p className="mt-1 mb-0 text-xs font-mono text-slate-400">{org.slug}</p>
                  </div>
                  <form action={setActiveOrganizationAction}>
                    <input type="hidden" name="organizationId" value={org.id} />
                    <input type="hidden" name="next" value={nextPath} />
                    <button className="primary w-full" type="submit">{enterLabel}</button>
                  </form>
                </div>
              );
            })}
          </div>
        </ExecutiveCard>
      ) : null}

      {/* Platform Team Members & Invitations */}
      {activeOrganization?.kind === 'platform' && (orgMembers.length > 0 || canInviteMembers) ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 mb-6">
          {orgMembers.length > 0 ? (
            <ExecutiveCard
              title={t('membersHeading')}
              subtitle={t('membersCopy')}
              badge={orgMembers.length}
              icon={<UserGroupIcon className="h-5 w-5" />}
              flush
              className={canInviteMembers ? 'xl:col-span-7' : 'xl:col-span-12'}
            >
              <div className="divide-y divide-slate-100">
                {orgMembers.map((row) => {
                  const isSelf = row.userId === session.user.id;
                  const targetIsOwner = isOrganizationOwnerRole(row.role);
                  const canRemoveThis =
                    canManageMembers &&
                    !(targetIsOwner && ownerCount <= 1) &&
                    (!targetIsOwner || actorIsOwner);
                  const canTransferToThis = actorIsOwner && !targetIsOwner && !isSelf;
                  return (
                    <div key={row.memberId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-full bg-[#18442e] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {(row.name || row.email).slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {row.name}
                              {isSelf ? ` · ${t('youLabel')}` : ''}
                            </span>
                            <StatusPill label={row.role} tone="emerald" />
                          </div>
                          <div className="text-xs text-slate-500 truncate">{row.email}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {canTransferToThis ? (
                          <form action={transferOrganizationOwnershipAction}>
                            <input type="hidden" name="memberId" value={row.memberId} />
                            <button className="ghost !py-1.5 !px-3 !text-xs !rounded-xl" type="submit">
                              {t('transferOwnership')}
                            </button>
                          </form>
                        ) : null}
                        {canRemoveThis ? (
                          <form action={removeOrganizationMemberAction}>
                            <input type="hidden" name="memberId" value={row.memberId} />
                            <button className="ghost !py-1.5 !px-3 !text-xs !rounded-xl !text-rose-700 hover:!bg-rose-50" type="submit">
                              {t('removeMember')}
                            </button>
                          </form>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </ExecutiveCard>
          ) : null}

          {canInviteMembers ? (
            <ExecutiveCard
              title={t('inviteHeading')}
              subtitle={activeOrganization.kind === 'platform' ? t('invitePlatformCopy') : t('inviteTenantCopy')}
              icon={<EnvelopeIcon className="h-5 w-5" />}
              className="xl:col-span-5"
            >
              <p className="mt-0 mb-3 text-xs text-slate-500">
                {t('inviteActiveOrg', {
                  name: activeOrganization.name,
                  role:
                    activeOrganization.role === 'owner'
                      ? t('roleOwner')
                      : activeOrganization.role === 'admin'
                        ? t('roleAdmin')
                        : activeOrganization.role === 'member'
                          ? t('roleMember')
                          : activeOrganization.role
                })}
              </p>
              <form action={inviteMemberAction} className="space-y-3">
                <div className="field !m-0">
                  <label htmlFor="inviteEmail" className="text-xs font-semibold text-slate-600">{tCommon('email')}</label>
                  <input
                    id="inviteEmail"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder={t('inviteEmailPlaceholder')}
                  />
                </div>
                <div className="field !m-0">
                  <label htmlFor="inviteRole" className="text-xs font-semibold text-slate-600">{t('role')}</label>
                  <select id="inviteRole" name="role" defaultValue={inviteRoles.includes('member') ? 'member' : inviteRoles[0]}>
                    {inviteRoles.map((role) => (
                      <option key={role} value={role}>
                        {t(`inviteRole.${role}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <button className="primary w-full" type="submit">{t('createInvitation')}</button>
              </form>
              <p className="mt-3 mb-0 text-[11.5px] text-slate-400">{t('inviteDeliveryHint')}</p>
            </ExecutiveCard>
          ) : null}
        </div>
      ) : null}

      {/* Account Shortcuts & Sign Out */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 mb-6">
        <Link
          href="/account/profile"
          className="rounded-2xl border border-slate-200/80 bg-white p-4 no-underline hover:border-[#18442e]/40 hover:shadow-sm transition flex items-center gap-3"
        >
          <span className="h-10 w-10 rounded-xl bg-emerald-50 text-[#18442e] flex items-center justify-center shrink-0">
            <UserCircleIcon className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-900">{t('navProfile')}</div>
            <div className="text-xs text-slate-500">Avatar, identity & contact</div>
          </div>
        </Link>
        <Link
          href="/account/preferences"
          className="rounded-2xl border border-slate-200/80 bg-white p-4 no-underline hover:border-[#18442e]/40 hover:shadow-sm transition flex items-center gap-3"
        >
          <span className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <Cog6ToothIcon className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-900">Settings</div>
            <div className="text-xs text-slate-500">Language & delivery channels</div>
          </div>
        </Link>
        <Link
          href="/account/password"
          className="rounded-2xl border border-slate-200/80 bg-white p-4 no-underline hover:border-[#18442e]/40 hover:shadow-sm transition flex items-center gap-3"
        >
          <span className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <KeyIcon className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-900">{t('resetPassword')}</div>
            <div className="text-xs text-slate-500">Password & recovery</div>
          </div>
        </Link>
        {canCreateOrg && !intent ? (
          <Link
            href="/projects/new"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 no-underline hover:border-[#18442e]/40 hover:shadow-sm transition flex items-center gap-3"
          >
            <span className="h-10 w-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <PlusIcon className="h-5 w-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900">{t('createCompanyBigCta')}</div>
              <div className="text-xs text-slate-500">Start a new buyer workspace</div>
            </div>
          </Link>
        ) : (
          <Link
            href="/ops"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 no-underline hover:border-[#18442e]/40 hover:shadow-sm transition flex items-center gap-3"
          >
            <span className="h-10 w-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <ShieldCheckIcon className="h-5 w-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900">{t('opsPortalLink')}</div>
              <div className="text-xs text-slate-500">Operations entry</div>
            </div>
          </Link>
        )}
      </div>

      {/* Advanced & Sign Out Footer */}
      <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>{t('dashboardFooterSeparated')}</span>
          {canCreateOrg && !intent ? (
            <Link className="text-[#18442e] font-semibold hover:underline" href="/organizations/new?kind=provider">
              <GlobeAltIcon className="inline h-3.5 w-3.5 me-0.5" />
              {t('startAsProvider')}
            </Link>
          ) : null}
        </div>
        <form action={signOutAction}>
          <button className="ghost !py-2 !px-4 !text-xs !rounded-xl inline-flex items-center gap-1.5" type="submit">
            <ArrowRightOnRectangleIcon className="h-4 w-4" />
            <span>{tCommon('signOut')}</span>
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/account');
