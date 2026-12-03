import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getUserProfileBundle } from '@blinkera/database/user-profiles';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { FormField } from '@/components/FormField';
import { ProfilePhotoField } from '@/components/ProfilePhotoField';
import { Link } from '@/i18n/navigation';
import { saveUserProfileAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';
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

  const bundle = await getUserProfileBundle(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId }
  );
  if (bundle.status !== 'ok') {
    await redirectLocalized('/account');
    throw new Error('User not found');
  }

  const profile = bundle.profile;
  const avatarVersion = profile?.updatedAt ? new Date(profile.updatedAt).getTime() : Date.now();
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
    >
      <FormMessage error={query.error} notice={query.notice} />

      <div className="profile-page-layout">
        <form action={saveUserProfileAction} className="profile-page-form" encType="multipart/form-data">
          <section className="profile-card">
            <header className="profile-card-head">
              <h2 className="profile-card-title">{t('photoTitle')}</h2>
              <p className="profile-card-copy">{t('photoCopy')}</p>
            </header>
            <ProfilePhotoField
              initialSrc={avatarSrc}
              initials={initials}
              label={t('photoLabel')}
              chooseLabel={t('photoChoose')}
              changeLabel={t('photoChange')}
              hint={t('photoHint')}
              pendingHint={t('photoPendingHint')}
            />
          </section>

          <section className="profile-card">
            <header className="profile-card-head">
              <h2 className="profile-card-title">{t('identityTitle')}</h2>
              <p className="profile-card-copy">{t('identityCopy')}</p>
            </header>
            <div className="profile-fields">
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
              <div className="profile-address-grid">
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
          </section>

          <section className="profile-card">
            <header className="profile-card-head">
              <h2 className="profile-card-title">{t('addressTitle')}</h2>
              <p className="profile-card-copy">{t('addressCopy')}</p>
            </header>
            <div className="profile-fields">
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
              <div className="profile-address-grid">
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
              <div className="profile-address-grid">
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
          </section>

          <section className="profile-card">
            <header className="profile-card-head">
              <h2 className="profile-card-title">{t('aboutTitle')}</h2>
              <p className="profile-card-copy">{t('aboutCopy')}</p>
            </header>
            <FormField
              id="bio"
              as="textarea"
              label={t('bio')}
              optionalLabel={t('optional')}
              inputProps={{
                name: 'bio',
                rows: 3,
                maxLength: 2000,
                defaultValue: profile?.bio ?? '',
                placeholder: t('bioPlaceholder')
              }}
            />
          </section>

          <div className="profile-save-bar">
            <p className="profile-save-hint">{t('saveHint')}</p>
            <div className="profile-save-actions">
              <Link className="button ghost" href="/account">
                {tCommon('cancel')}
              </Link>
              <button className="primary" type="submit">
                {t('save')}
              </button>
            </div>
          </div>
        </form>

        <aside className="profile-page-aside">
          <section className="profile-side-note">
            <h2 className="profile-side-title">{t('tipsTitle')}</h2>
            <ul className="profile-side-list">
              <li>{t('tip1')}</li>
              <li>{t('tip2')}</li>
              <li>{t('tip3')}</li>
            </ul>
          </section>
          <section className="profile-side-note">
            <h2 className="profile-side-title">{t('companyTitle')}</h2>
            <p className="profile-side-copy">{t('companyCopy')}</p>
            <Link href="/account/company-profile" className="button ghost profile-side-cta">
              {t('companyCta')}
            </Link>
          </section>
        </aside>
      </div>
    </DashboardShell>
  );
}
