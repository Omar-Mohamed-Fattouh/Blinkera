import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getEcoPublicProfile, ProviderEcoError } from '@blinkera/database/provider-ecosystem';
import { getPublishedProviderReputation } from '@blinkera/database/provider-reviews';
import { AuthShell } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { ToastMessage } from '@/components/ToastMessage';
import { ecoActor, ecoDb } from '@/lib/server/provider-eco-api';
import { PublicProfileView } from '@/components/provider-ecosystem/PublicProfile';
import { type PublicProfile } from '@/components/provider-ecosystem/profile-utils';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { readDashboardIdentity } from '@/lib/server/dashboard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function PublicProviderProfilePage({
  params
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProviderPublic');
  const ar = locale === 'ar';
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return (
      <AuthShell area="marketing" title={t('title')} lede={t('verifyFirst')}>
        <Link href="/account" className="button primary">{t('openAccount')}</Link>
      </AuthShell>
    );
  }

  let profile: PublicProfile;
  let reputation: Awaited<ReturnType<typeof getPublishedProviderReputation>>;
  try {
    const db = ecoDb();
    const viewer = await ecoActor(null, true);
    const projected = await getEcoPublicProfile(db, slug, viewer, true);
    profile = JSON.parse(JSON.stringify(projected)) as PublicProfile;
    reputation = await getPublishedProviderReputation(db, projected.organizationId);
  } catch (error) {
    if (error instanceof ProviderEcoError && error.code === 'not_found') {
      notFound();
    }
    logServerError('provider.public_read_failed', 'providers', error);
    return (
      <AuthShell area="marketing" title={t('title')} lede={t('unavailable')}>
        <ToastMessage kind="error">{t('unavailable')}</ToastMessage>
      </AuthShell>
    );
  }

  const lang = ar ? 'ar' : 'en';

  return (
    <ProviderProfileShell locale={lang}>
      <PublicProfileView profile={profile} locale={lang} />

      {reputation.reviewCount > 0 ? (
        <section className="mt-6 rounded-md border border-line bg-white p-5">
          <h2 className="mb-3 text-base font-semibold">{t('reputation')}</h2>
          <p className="notice">
            {ar ? 'متوسطات التقييمات المنشورة من المشترين عن اتفاقيات مسجلة فقط، ولا تمثل تزكية من المنصة.' : reputation.note}
          </p>
          <p className="muted">
            {t('reviews')}: {reputation.reviewCount}
            {reputation.averageRating != null ? ` · ${t('average')}: ${reputation.averageRating}` : ''}
          </p>
          <ul className="summary-list">
            {([
              ['dimQuality', reputation.dimensions.quality],
              ['dimCommunication', reputation.dimensions.communication],
              ['dimProfessionalism', reputation.dimensions.professionalism],
              ['dimTimeliness', reputation.dimensions.timeliness],
              ['dimValue', reputation.dimensions.value]
            ] as const).map(([key, value]) => value != null ? (
              <li key={key}><strong>{t(key)}:</strong> {value}</li>
            ) : null)}
          </ul>
        </section>
      ) : null}

      <div className="dash-action-buttons mt-6">
        <Link href="/support/new" className="button ghost">
          {ar ? 'تذكرة دعم' : 'Support ticket'}
        </Link>
        <Link href="/providers" className="button ghost">{t('backDirectory')}</Link>
      </div>
    </ProviderProfileShell>
  );
}

async function ProviderProfileShell({ locale, children }: { locale: 'en' | 'ar'; children: React.ReactNode }) {
  const identity = await readDashboardIdentity();
  return (
    <>
      <SiteHeader
        area="marketing"
        signedIn={Boolean(identity)}
        activeOrganizationName={identity?.organizationName}
        userName={identity?.userName}
        userEmail={identity?.userEmail}
        userImage={identity?.userImage}
        unreadNotificationCount={identity?.unreadNotificationCount ?? 0}
      />
      <main className="hub-page" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
        <div className="mx-auto min-w-0 max-w-[1080px]">{children}</div>
      </main>
      <SiteFooter area="marketing" />
    </>
  );
}

export const generateMetadata = pageMetadata('/providers/[slug]');
