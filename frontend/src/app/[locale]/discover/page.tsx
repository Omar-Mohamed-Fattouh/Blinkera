import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listDiscoverySessionsForUser } from '@blinkera/database/ai-discovery';
import {
  liveBusinessBriefSchema,
  type IndustryProfile
} from '@blinkera/domain/conversational-discovery';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { DiscoveryChatHome } from '@/components/discovery/DiscoveryChatHome';
import type { DiscoverySessionCardItem } from '@/components/discovery/DiscoverySessionList';
import { discoveryStageLabel } from '@/lib/i18n/discovery-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { requireBuyerDiscoveryAccess } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function cleanFallbackTitle(ideaText: string | null | undefined, untitled: string): string {
  const raw = (ideaText ?? '').trim();
  if (!raw) return untitled;
  const firstLine = raw.split(/\r?\n/)[0]?.trim() ?? raw;
  const stripped = firstLine
    .replace(/^project\s*title\s*:\s*/i, '')
    .replace(/\s*what\s+are\s+you\s+trying\s+to\s+build.*$/i, '')
    .trim();
  const base = stripped || firstLine;
  return base.length > 88 ? `${base.slice(0, 88).trimEnd()}…` : base;
}

function cleanSnippet(text: string | null | undefined, title: string): string | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  const cleaned = raw
    .replace(/project\s*title\s*:[^\n]*\n?/gi, '')
    .replace(/what\s+are\s+you\s+trying\s+to\s+build[^?]*\?\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.toLowerCase() === title.toLowerCase()) return null;
  return cleaned.length > 130 ? `${cleaned.slice(0, 130).trimEnd()}…` : cleaned;
}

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
  const tChat = await getTranslations('ConversationalDiscovery');
  const query = await searchParams;

  const access = await requireBuyerDiscoveryAccess('/discover');

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const listed = await listDiscoverySessionsForUser(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId, limit: 24 }
  );

  const industryNames: Record<IndustryProfile, string> = {
    general: tChat('industryLabels.general'),
    manufacturing: tChat('industryLabels.manufacturing'),
    software: tChat('industryLabels.software'),
    construction: tChat('industryLabels.construction'),
    food: tChat('industryLabels.food'),
    retail: tChat('industryLabels.retail'),
    services: tChat('industryLabels.services')
  };

  const sessionCards: DiscoverySessionCardItem[] = listed.sessions.map((row) => {
    const rawJson = typeof row.briefJson === 'string'
      ? (() => { try { return JSON.parse(row.briefJson); } catch { return null; } })()
      : row.briefJson;
    const parsedBrief = liveBusinessBriefSchema.safeParse(rawJson);
    const brief = parsedBrief.success ? parsedBrief.data : null;
    const rawObj = rawJson && typeof rawJson === 'object' ? (rawJson as Record<string, unknown>) : null;
    const rawOverview = rawObj?.overview && typeof rawObj.overview === 'object' ? (rawObj.overview as Record<string, { value?: string }>) : null;
    const rawBudget = rawObj?.budgetAndResources && typeof rawObj.budgetAndResources === 'object' ? (rawObj.budgetAndResources as Record<string, { value?: string }>) : null;

    const rawTitle = typeof rawObj?.title === 'string' ? rawObj.title.trim() : '';
    const title =
      (brief?.title && brief.title.trim().length > 0 ? brief.title.trim() : null) ??
      (rawTitle || null) ??
      cleanFallbackTitle(row.ideaText, tChat('untitledSession'));

    const subtitle =
      cleanSnippet(brief?.overview.objective.value ?? rawOverview?.objective?.value, title) ??
      cleanSnippet(row.ideaText, title);

    const industryProfile = (brief?.industryProfile ?? (typeof rawObj?.industryProfile === 'string' ? rawObj.industryProfile : undefined)) as IndustryProfile | undefined;
    const industryLabel =
      industryProfile && industryProfile !== 'general' && industryProfile in industryNames
        ? industryNames[industryProfile]
        : null;

    const location = (brief?.overview.location.value ?? rawOverview?.location?.value)?.trim() || null;
    const budget = (brief?.budgetAndResources.estimatedBudget.value ?? rawBudget?.estimatedBudget?.value)?.trim() || null;
    const requirementsCount =
      brief?.requirements.length ??
      (Array.isArray(rawObj?.requirements) ? rawObj.requirements.length : 0);

    const stageUpper = row.stage.toUpperCase();
    const statusBucket: DiscoverySessionCardItem['statusBucket'] =
      stageUpper === 'APPROVED_BY_BUYER' ||
      stageUpper === 'SUBMITTED_FOR_OPERATIONS_REVIEW' ||
      Boolean(row.projectId)
        ? 'approved'
        : stageUpper === 'BLUEPRINT_READY_FOR_REVIEW'
          ? 'ready'
          : 'in_progress';

    return {
      id: row.id,
      title,
      subtitle,
      stage: row.stage,
      stageLabel: discoveryStageLabel(t, row.stage),
      statusBucket,
      completenessScore: row.completenessScore,
      industryLabel,
      location,
      budget,
      requirementsCount,
      projectId: row.projectId ?? null,
      updatedAtIso: row.updatedAt.toISOString()
    };
  });

  return (
    <DashboardShell
      area="customer"
      title={tChat('pageTitle')}
      lede={tChat('pageLede')}
      hero={false}
      pageHead={false}
      flush
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <DiscoveryChatHome
        locale={locale}
        initialSessions={sessionCards}
        manualFormLabel={tChat('useManualForm')}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/discover');
