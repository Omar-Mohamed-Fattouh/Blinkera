import { pageMetadata } from '@/lib/seo';
import {
  CheckBadgeIcon,
  Cog6ToothIcon,
  EnvelopeIcon,
  KeyIcon,
  LockClosedIcon,
  ShieldCheckIcon,
  UserCircleIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveHero,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { requestPasswordResetAction } from '@/lib/server/auth-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export const dynamic = 'force-dynamic';

export default async function PasswordResetRequestPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;
  const identity = await readDashboardIdentity();

  if (!identity) {
    return (
      <AuthShell area="auth" title={t('passwordTitle')} lede={t('passwordLede')}>
        <FormMessage error={query.error} notice={query.notice} />
        <form action={requestPasswordResetAction} className="auth-form">
          <div className="field">
            <label htmlFor="email">{tCommon('email')}</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </div>
          <div className="auth-actions auth-actions-stack">
            <button className="primary auth-submit" type="submit">
              {t('sendReset')}
            </button>
          </div>
        </form>
        <p className="auth-notice">{t('passwordOtpHint')}</p>
        <p className="auth-switch">
          <Link href="/login" className="text-link">{t('returnToSignIn')}</Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <DashboardShell
      area="hub"
      title={t('passwordTitle')}
      lede={t('passwordLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Account Protection & Recovery"
        title={t('passwordTitle')}
        subtitle={t('passwordLede')}
        actions={
          <>
            <Link
              href="/account/profile"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <UserCircleIcon className="h-4 w-4" />
              <span>My profile</span>
            </Link>
            <Link
              href="/account/preferences"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              <Cog6ToothIcon className="h-4 w-4" />
              <span>Settings</span>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <ExecutiveCard
          title="Password & Recovery OTP"
          subtitle={t('passwordOtpHint')}
          icon={<KeyIcon className="h-5 w-5" />}
          className="xl:col-span-7"
        >
          <form action={requestPasswordResetAction} className="space-y-4">
            <div className="field !m-0">
              <label htmlFor="email" className="text-xs font-semibold text-slate-600">
                {tCommon('email')}
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                defaultValue={identity.userEmail}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Link href="/account" className="button ghost !py-2 !px-4 !text-xs !rounded-xl">
                {tCommon('openHub')}
              </Link>
              <button className="primary !py-2.5 !px-5 !text-xs !rounded-xl" type="submit">
                {t('sendReset')}
              </button>
            </div>
          </form>
        </ExecutiveCard>

        <ExecutiveCard
          title="Security Posture"
          subtitle="Current verification and session safeguards on your account."
          icon={<ShieldCheckIcon className="h-5 w-5" />}
          className="xl:col-span-5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-slate-200/75 bg-slate-50/50 px-3.5 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <EnvelopeIcon className="h-4.5 w-4.5 text-[#18442e] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">Primary Email</div>
                  <div className="text-[11.5px] text-slate-500 truncate">{identity.userEmail}</div>
                </div>
              </div>
              <StatusPill label="Verified" tone="emerald" />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200/75 bg-slate-50/50 px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <LockClosedIcon className="h-4.5 w-4.5 text-[#18442e] shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900">Session Guard</div>
                  <div className="text-[11.5px] text-slate-500">HTTP-only Better Auth cookie</div>
                </div>
              </div>
              <StatusPill label="Active" tone="emerald" />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200/75 bg-slate-50/50 px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <CheckBadgeIcon className="h-4.5 w-4.5 text-indigo-600 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900">One-Time Reset Code</div>
                  <div className="text-[11.5px] text-slate-500">Short-lived email verification</div>
                </div>
              </div>
              <StatusPill label="Enabled" tone="indigo" />
            </div>
          </div>
        </ExecutiveCard>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/account/password');
