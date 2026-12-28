import { pageMetadata } from '@/lib/seo';
import {
  BuildingOffice2Icon,
  CameraIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  KeyIcon,
  LightBulbIcon,
  MapPinIcon,
  UserCircleIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getUserProfileBundle } from '@blinkera/database/user-profiles';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { ProviderEntryCard } from '@/components/provider-ecosystem/ProviderEntryCard';
import { FormField } from '@/components/FormField';
import { ProfilePhotoField } from '@/components/ProfilePhotoField';
import {
  ExecutiveCard,
  ExecutiveHero
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { saveUserProfileAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { userInitials } from '@/lib/user-initials';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function PersonalProfilePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Profile');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login?next=%2Faccount%2Fprofile');
    throw new Error('Unauthenticated');
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('No identity');
  }
  const activeOrg = await readActiveOrganization();

  const bundle = await getUserProfileBundle(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId }
  );
  if (bundle.status !== 'ok') {
    await redirectLocalized('/account');
    throw new Error('User not found');
  }

  const profile = bundle.profile;
  const avatarVersion = profile?.updatedAt ? new Date(profile.updatedAt).getTime() : 0;
  const avatarSrc = profile?.avatarStorageKey
    ? `/api/account/avatar?v=${avatarVersion}`
    : bundle.account.image;
  const initials = userInitials(bundle.account.name);

  return (
    <DashboardShell
      area="hub"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      userImage={avatarSrc ?? identity.userImage}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Personal Account"
        title={t('title')}
        subtitle={t('lede')}
        actions={
          <>
            <Link
              href="/account/preferences"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <Cog6ToothIcon className="h-4 w-4" />
              <span>Settings</span>
            </Link>
            <Link
              href="/account/password"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <KeyIcon className="h-4 w-4" />
              <span>Security</span>
            </Link>
          </>
        }
      />

      <ProviderEntryCard locale={locale} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form action={saveUserProfileAction} className="xl:col-span-8 space-y-6">
          <ExecutiveCard
            title={t('photoTitle')}
            subtitle={t('photoCopy')}
            icon={<CameraIcon className="h-5 w-5" />}
          >
            <ProfilePhotoField
              initialSrc={avatarSrc}
              initials={initials}
              label={t('photoLabel')}
              chooseLabel={t('photoChoose')}
              changeLabel={t('photoChange')}
              hint={t('photoHint')}
              pendingHint={t('photoPendingHint')}
            />
          </ExecutiveCard>

          <ExecutiveCard
            title={t('identityTitle')}
            subtitle={t('identityCopy')}
            icon={<UserCircleIcon className="h-5 w-5" />}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="name"
                  label={t('name')}
                  required
                  inputProps={{
                    name: 'name',
                    required: true,
                    minLength: 2,
                    maxLength: 120,
                    defaultValue: bundle.account.name,
                    autoComplete: 'name',
                    placeholder: t('namePlaceholder')
                  }}
                />
                <FormField
                  id="email"
                  label={t('email')}
                  hint={t('emailHint')}
                  inputProps={{
                    name: 'email',
                    type: 'email',
                    defaultValue: bundle.account.email,
                    readOnly: true,
                    disabled: true
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="phone"
                  label={t('phone')}
                  inputProps={{
                    name: 'phone',
                    type: 'tel',
                    maxLength: 40,
                    defaultValue: profile?.phone ?? '',
                    autoComplete: 'tel',
                    placeholder: t('phonePlaceholder')
                  }}
                />
                <FormField
                  id="phoneSecondary"
                  label={t('phoneSecondary')}
                  optionalLabel={t('optional')}
                  inputProps={{
                    name: 'phoneSecondary',
                    type: 'tel',
                    maxLength: 40,
                    defaultValue: profile?.phoneSecondary ?? '',
                    autoComplete: 'tel',
                    placeholder: t('phoneSecondaryPlaceholder')
                  }}
                />
              </div>

              <FormField
                id="jobTitle"
                label={t('jobTitle')}
                optionalLabel={t('optional')}
                inputProps={{
                  name: 'jobTitle',
                  maxLength: 160,
                  defaultValue: profile?.jobTitle ?? '',
                  autoComplete: 'organization-title',
                  placeholder: t('jobTitlePlaceholder')
                }}
              />
            </div>
          </ExecutiveCard>

          {activeOrg.status === 'ready' && identity.organizationKind !== 'platform' ? (
            <ExecutiveCard
              title={t('workspaceTitle')}
              subtitle={t('workspaceCopy')}
              icon={<BuildingOffice2Icon className="h-5 w-5" />}
            >
              <FormField
                id="workspaceName"
                label={t('workspaceName')}
                hint={t('workspaceNameHint')}
                inputProps={{
                  name: 'workspaceName',
                  minLength: 2,
                  maxLength: 120,
                  defaultValue: identity.organizationName ?? '',
                  autoComplete: 'organization',
                  placeholder: t('workspaceNamePlaceholder')
                }}
              />
            </ExecutiveCard>
          ) : null}

          <ExecutiveCard
            title={t('addressTitle')}
            subtitle={t('addressCopy')}
            icon={<MapPinIcon className="h-5 w-5" />}
          >
            <div className="space-y-4">
              <FormField
                id="addressLine1"
                label={t('addressLine1')}
                inputProps={{
                  name: 'addressLine1',
                  maxLength: 200,
                  defaultValue: profile?.addressLine1 ?? '',
                  autoComplete: 'address-line1',
                  placeholder: t('addressLine1Placeholder')
                }}
              />
              <FormField
                id="addressLine2"
                label={t('addressLine2')}
                optionalLabel={t('optional')}
                inputProps={{
                  name: 'addressLine2',
                  maxLength: 200,
                  defaultValue: profile?.addressLine2 ?? '',
                  autoComplete: 'address-line2',
                  placeholder: t('addressLine2Placeholder')
                }}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="city"
                  label={t('city')}
                  inputProps={{
                    name: 'city',
                    maxLength: 120,
                    defaultValue: profile?.city ?? '',
                    autoComplete: 'address-level2',
                    placeholder: t('cityPlaceholder')
                  }}
                />
                <FormField
                  id="region"
                  label={t('region')}
                  inputProps={{
                    name: 'region',
                    maxLength: 120,
                    defaultValue: profile?.region ?? '',
                    autoComplete: 'address-level1',
                    placeholder: t('regionPlaceholder')
                  }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="postalCode"
                  label={t('postalCode')}
                  inputProps={{
                    name: 'postalCode',
                    maxLength: 32,
                    defaultValue: profile?.postalCode ?? '',
                    autoComplete: 'postal-code',
                    placeholder: t('postalCodePlaceholder')
                  }}
                />
                <FormField
                  id="country"
                  label={t('country')}
                  inputProps={{
                    name: 'country',
                    maxLength: 120,
                    defaultValue: profile?.country ?? '',
                    autoComplete: 'country-name',
                    placeholder: t('countryPlaceholder')
                  }}
                />
              </div>
            </div>
          </ExecutiveCard>

          <ExecutiveCard
            title={t('aboutTitle')}
            subtitle={t('aboutCopy')}
            icon={<DocumentTextIcon className="h-5 w-5" />}
          >
            <FormField
              id="bio"
              as="textarea"
              label={t('bio')}
              optionalLabel={t('optional')}
              inputProps={{
                name: 'bio',
                rows: 4,
                maxLength: 2000,
                defaultValue: profile?.bio ?? '',
                placeholder: t('bioPlaceholder')
              }}
            />
          </ExecutiveCard>

          <div className="relative md:sticky md:bottom-4 z-10 rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-md px-5 py-3.5 shadow-[0_8px_28px_rgba(15,23,42,0.08)] flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-xs text-slate-500">{t('saveHint')}</p>
            <div className="flex items-center gap-2.5">
              <Link className="button ghost !py-2 !px-4 !text-xs !rounded-xl" href="/account">
                {tCommon('cancel')}
              </Link>
              <button className="primary !py-2 !px-5 !text-xs !rounded-xl" type="submit">
                {t('save')}
              </button>
            </div>
          </div>
        </form>

        <aside className="xl:col-span-4 space-y-5">
          <ExecutiveCard
            title={t('tipsTitle')}
            icon={<LightBulbIcon className="h-5 w-5" />}
          >
            <ul className="m-0 ps-4 space-y-2 text-xs text-slate-600 leading-relaxed">
              <li>{t('tip1')}</li>
              <li>{t('tip2')}</li>
              <li>{t('tip3')}</li>
            </ul>
          </ExecutiveCard>

          {identity.workspaceArea === 'customer' || identity.workspaceArea === 'provider' ? (
            <ExecutiveCard
              title={t('companyTitle')}
              subtitle={t('companyCopy')}
              icon={<BuildingOffice2Icon className="h-5 w-5" />}
            >
              <Link
                href={identity.workspaceArea === 'provider' ? '/provider' : '/account/company-profile'}
                className="button primary w-full text-center"
              >
                {t('companyCta')}
              </Link>
            </ExecutiveCard>
          ) : null}
        </aside>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/account/profile');
