import { pageMetadata } from '@/lib/seo';
import {
  BanknotesIcon,
  BuildingOffice2Icon,
  FolderIcon,
  GlobeAltIcon,
  UserCircleIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getBuyerProfileSummary } from '@blinkera/database/buyer-profiles';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveHero,
  ExecutiveKpiCard
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { saveBuyerProfileAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { requireCustomerWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

export default async function CompanyProfilePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const workspace = await requireCustomerWorkspace('/account/company-profile');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const summary = await getBuyerProfileSummary(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: workspace.userId, organizationId: workspace.organizationId }
  );

  return (
    <DashboardShell
      area="customer"
      title={t('buyerProfileTitle')}
      lede={t('buyerProfileLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      userImage={identity.userImage}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Organization Identity"
        title={t('buyerProfileTitle')}
        subtitle={t('buyerProfileLede')}
        actions={
          <Link
            href="/account/profile"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
          >
            <UserCircleIcon className="h-4 w-4" />
            <span>My profile</span>
          </Link>
        }
      />

      {summary.status === 'ok' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <ExecutiveKpiCard
            label={t('projectsCount')}
            value={summary.projectCount}
            icon={<FolderIcon className="h-4.5 w-4.5" />}
            tone="emerald"
          />
          <ExecutiveKpiCard
            label={t('transactionsTitle')}
            value={summary.transactionCount}
            icon={<BanknotesIcon className="h-4.5 w-4.5" />}
            tone="indigo"
          />
          <ExecutiveKpiCard
            label={t('industry')}
            value={summary.profile?.industry || '—'}
            icon={<GlobeAltIcon className="h-4.5 w-4.5" />}
            tone="sky"
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <ExecutiveCard
          title={t('buyerProfileTitle')}
          subtitle={t('buyerProfileLede')}
          icon={<BuildingOffice2Icon className="h-5 w-5" />}
          className="xl:col-span-8"
        >
          <form action={saveBuyerProfileAction} className="space-y-4">
            <div className="field !m-0">
              <label htmlFor="displayName" className="text-xs font-semibold text-slate-600">
                {t('displayName')}
              </label>
              <input
                id="displayName"
                name="displayName"
                required
                defaultValue={
                  summary.status === 'ok'
                    ? summary.profile?.displayName ?? identity.organizationName ?? ''
                    : ''
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="field !m-0">
                <label htmlFor="industry" className="text-xs font-semibold text-slate-600">
                  {t('industry')}
                </label>
                <input
                  id="industry"
                  name="industry"
                  defaultValue={summary.status === 'ok' ? summary.profile?.industry ?? '' : ''}
                />
              </div>
              <div className="field !m-0">
                <label htmlFor="location" className="text-xs font-semibold text-slate-600">
                  {t('location')}
                </label>
                <input
                  id="location"
                  name="location"
                  defaultValue={summary.status === 'ok' ? summary.profile?.location ?? '' : ''}
                />
              </div>
            </div>

            <div className="field !m-0">
              <label htmlFor="businessDescription" className="text-xs font-semibold text-slate-600">
                {t('businessDescription')}
              </label>
              <textarea
                id="businessDescription"
                name="businessDescription"
                rows={5}
                defaultValue={
                  summary.status === 'ok' ? summary.profile?.businessDescription ?? '' : ''
                }
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button type="submit" className="primary !px-6">
                {t('saveProfile')}
              </button>
            </div>
          </form>
        </ExecutiveCard>

        <ExecutiveCard
          title="Workspace Visibility"
          subtitle="How your company identity appears across Blinkera."
          icon={<GlobeAltIcon className="h-5 w-5" />}
          className="xl:col-span-4"
        >
          <ul className="m-0 ps-4 space-y-2.5 text-xs text-slate-600 leading-relaxed">
            <li>Your company name and industry help Operations and verified providers tailor commercial proposals accurately.</li>
            <li>Project budgets and confidential briefs remain strictly protected until you approve publication.</li>
            <li>Keep your location up to date for regional compliance and tax invoice alignment.</li>
          </ul>
        </ExecutiveCard>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/account/company-profile');
