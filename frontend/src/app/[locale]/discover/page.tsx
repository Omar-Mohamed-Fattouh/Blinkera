import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listDiscoverySessionsForUser } from '@blinkera/database/ai-discovery';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { discoveryStageLabel } from '@/lib/i18n/discovery-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { startDiscoveryAction } from '@/lib/server/discovery-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EXAMPLE_IDEA_KEYS = ['exampleClothing', 'exampleCafe', 'exampleFactory'] as const;

export default async function DiscoverStartPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('AiDiscovery');
  const query = await searchParams;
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

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const listed = await listDiscoverySessionsForUser(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId, limit: 6 }
  );

  return (
    <DashboardShell
      area="customer"
      title={t('heroHeadline')}
      lede={t('heroLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{t('honesty')}</p>

      <section className="discovery-hero">
        <form action={startDiscoveryAction} className="discovery-start-form">
          <input type="hidden" name="locale" value={locale} />
          <label className="discovery-start-label">
            <span>{t('ideaLabel')}</span>
            <textarea
              name="ideaText"
              rows={5}
              required
              minLength={8}
              maxLength={2000}
              placeholder={t('ideaPlaceholder')}
              className="discovery-start-input"
            />
          </label>
          <button className="primary" type="submit">{t('start')}</button>
        </form>

        <div className="discovery-examples">
          <p className="discovery-examples-title">{t('examplesTitle')}</p>
          <ul className="discovery-examples-list">
            {EXAMPLE_IDEA_KEYS.map((key) => (
              <li key={key}>
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {listed.sessions.length > 0 ? (
        <section className="discovery-resume mt-6">
          <h2 className="discovery-section-title">{t('resumeTitle')}</h2>
          <ul className="discovery-resume-list">
            {listed.sessions.map((session) => (
              <li key={session.id}>
                <Link href={`/discover/${session.id}`} className="discovery-resume-card">
                  <strong>{session.ideaText.slice(0, 120)}{session.ideaText.length > 120 ? '…' : ''}</strong>
                  <span className="muted">
                    {discoveryStageLabel(t, session.stage)} · {session.completenessScore}%
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </DashboardShell>
  );
}
