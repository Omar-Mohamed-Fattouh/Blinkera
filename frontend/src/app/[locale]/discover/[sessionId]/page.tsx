import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { buildWelcomeDiscoveryMessage } from '@blinkera/ai/conversational-discovery';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  getConversationalDiscoverySession,
  getLatestBlueprintForSession,
  listDiscoverySessionsForUser
} from '@blinkera/database/ai-discovery';
import {
  liveBusinessBriefSchema,
  type IndustryProfile
} from '@blinkera/domain/conversational-discovery';
import {
  buildQuestionContext,
  generateBusinessInsights
} from '@blinkera/domain/discovery-intelligence';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ConversationalDiscoveryWorkspace,
  type ClientDiscoveryMessage
} from '@/components/discovery/ConversationalDiscoveryWorkspace';
import { DiscoveryChatHome } from '@/components/discovery/DiscoveryChatHome';
import type { DiscoverySessionCardItem } from '@/components/discovery/DiscoverySessionList';
import { discoveryStageLabel } from '@/lib/i18n/discovery-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { requireBuyerDiscoveryAccess } from '@/lib/server/workspace-guard';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DiscoverSessionPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; sessionId: string }>;
  searchParams: Promise<{ error?: string; notice?: string; view?: string }>;
}) {
  const { locale, sessionId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ConversationalDiscovery');
  const tAi = await getTranslations('AiDiscovery');
  const query = await searchParams;

  if (!z.uuid().safeParse(sessionId).success) {
    notFound();
  }

  const access = await requireBuyerDiscoveryAccess(`/discover/${sessionId}`);
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  let loaded: Awaited<ReturnType<typeof getConversationalDiscoverySession>>;
  try {
    loaded = await getConversationalDiscoverySession(db, {
      sessionId,
      userId: access.userId
    });
  } catch (error) {
    logServerError('discovery.session_load_failed', 'customer', error);
    return (
      <DashboardShell
        area="customer"
        title={t('pageTitle')}
        lede={t('unavailable')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <ToastMessage kind="error">{t('unavailable')}</ToastMessage>
      </DashboardShell>
    );
  }

  if (loaded.status !== 'ok') {
    notFound();
  }

  // Once a project exists, the project page is the single source of truth.
  // The Brief Studio is for pre-creation review only.
  if (loaded.session.projectId && query.view === 'brief') {
    await redirectLocalized(`/projects/${loaded.session.projectId}`);
    throw new Error('Redirecting to project workspace.');
  }

  const [blueprint, activeOrg] = await Promise.all([
    getLatestBlueprintForSession(db, { sessionId, userId: access.userId }),
    readActiveOrganization()
  ]);
  const hasBlueprint = blueprint.status === 'ok';
  const needsCompanyName = activeOrg.status === 'no_organization';

  const initialMessages: ClientDiscoveryMessage[] =
    loaded.messages.length > 0
      ? loaded.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          metadata: m.metadata,
          attachmentId: m.attachmentId,
          adapter: m.adapter,
          createdAt: m.createdAt.toISOString()
        }))
      : [
          {
            id: 'welcome-bootstrap',
            role: 'assistant',
            content: buildWelcomeDiscoveryMessage(locale),
            createdAt: loaded.session.createdAt.toISOString()
          },
          ...(loaded.session.ideaText.trim()
            ? [
                {
                  id: 'idea-bootstrap',
                  role: 'user' as const,
                  content: loaded.session.ideaText,
                  createdAt: loaded.session.createdAt.toISOString()
                }
              ]
            : [])
        ];

  const lastAssistantMeta = [...initialMessages].reverse().find((m) => m.role === 'assistant')?.metadata;
  const initialFallbackReason =
    typeof lastAssistantMeta?.fallbackReason === 'string'
      ? lastAssistantMeta.fallbackReason
      : null;

  const initialInsights = generateBusinessInsights(loaded.brief, loaded.metrics, locale);
  const initialQuestionContext = buildQuestionContext(loaded.brief, loaded.metrics, locale);

  if (query.view !== 'brief') {
    const listed = await listDiscoverySessionsForUser(db, { userId: access.userId, limit: 24 });
    const industryNames: Record<IndustryProfile, string> = {
      general: t('industryLabels.general'),
      manufacturing: t('industryLabels.manufacturing'),
      software: t('industryLabels.software'),
      construction: t('industryLabels.construction'),
      food: t('industryLabels.food'),
      retail: t('industryLabels.retail'),
      services: t('industryLabels.services')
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
      const fallbackFirstLine = (row.ideaText ?? '').split(/\r?\n/)[0]?.trim() || t('untitledSession');
      const title =
        (brief?.title && brief.title.trim().length > 0 ? brief.title.trim() : null) ??
        (rawTitle || null) ??
        (fallbackFirstLine.length > 88 ? `${fallbackFirstLine.slice(0, 88).trimEnd()}…` : fallbackFirstLine);

      const subtitleRaw = (brief?.overview.objective.value ?? rawOverview?.objective?.value ?? row.ideaText ?? '').trim();
      const subtitle =
        subtitleRaw && subtitleRaw.toLowerCase() !== title.toLowerCase()
          ? (subtitleRaw.length > 130 ? `${subtitleRaw.slice(0, 130).trimEnd()}…` : subtitleRaw)
          : null;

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
        stageLabel: discoveryStageLabel(tAi, row.stage),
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

    const docNamesById = new Map(loaded.documents.map((doc) => [doc.id, doc.fileName]));

    return (
      <DashboardShell
        area="customer"
        title={loaded.brief.title || t('pageTitle')}
        lede={t('pageLede')}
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
          key={sessionId}
          locale={locale}
          initialSessions={sessionCards}
          manualFormLabel={tAi('manualForm')}
          initialActiveSession={{
            sessionId,
            title: loaded.brief.title || t('pageTitle'),
            messages: initialMessages
              .filter((m) => m.role === 'user' || m.role === 'assistant')
              .map((m) => ({
                id: m.id,
                role: m.role,
                content: m.content,
                attachmentName: m.attachmentId ? (docNamesById.get(m.attachmentId) ?? null) : null
              })),
            brief: loaded.brief,
            metrics: loaded.metrics
          }}
        />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      area="customer"
      title={loaded.brief.title || t('pageTitle')}
      lede={t('pageLede')}
      hero={false}
      pageHead={false}
      flush
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ConversationalDiscoveryWorkspace
        sessionId={sessionId}
        locale={locale}
        initialMessages={initialMessages}
        initialBrief={loaded.brief}
        initialMetrics={loaded.metrics}
        initialInsights={initialInsights}
        initialQuestionContext={initialQuestionContext}
        initialDocuments={loaded.documents.map((doc) => ({
          id: doc.id,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          reviewStatus: doc.reviewStatus,
          extractionAdapter: doc.extractionAdapter,
          extractedText: doc.extractedText
        }))}
        initialAdapter={loaded.session.adapter}
        initialFallbackReason={initialFallbackReason}
        hasBlueprint={hasBlueprint}
        linkedProjectId={loaded.session.projectId ?? null}
        needsCompanyName={needsCompanyName}
        labels={{
          consultantTitle: t('consultantTitle'),
          consultantSubtitle: t('consultantSubtitle'),
          youLabel: t('youLabel'),
          consultantLabel: t('consultantLabel'),
          systemLabel: t('systemLabel'),
          composerPlaceholder: t('composerPlaceholder'),
          send: t('send'),
          sending: t('sending'),
          attachFile: t('attachFile'),
          retry: t('retry'),
          aiThinking: t('aiThinking'),
          adapterLiveOpenAi: t('adapterLiveOpenAi'),
          adapterLiveGemini: t('adapterLiveGemini'),
          adapterGuided: t('adapterGuided'),
          completenessLabel: t('completenessLabel'),
          completenessHint: t('completenessHint'),
          readinessLabel: t('readinessLabel'),
          readinessNotReady: t('readinessNotReady'),
          readinessNeedsConfirmation: t('readinessNeedsConfirmation'),
          readinessReady: t('readinessReady'),
          completedSections: t('completedSections'),
          missingMandatory: t('missingMandatory'),
          optionalMissing: t('optionalMissing'),
          needsConfirmationLabel: t('needsConfirmationLabel'),
          contradictionsHeading: t('contradictionsHeading'),
          briefHeading: t('briefHeading'),
          requirementsHeading: t('requirementsHeading'),
          documentsHeading: t('documentsHeading'),
          edit: t('edit'),
          confirm: t('confirm'),
          reject: t('reject'),
          save: t('save'),
          cancel: t('cancel'),
          emptyField: t('emptyField'),
          previouslyLabel: t('previouslyLabel'),
          statusConfirmed: t('statusConfirmed'),
          statusSuggested: t('statusSuggested'),
          statusInferred: t('statusInferred'),
          statusMissing: t('statusMissing'),
          statusNeedsClarification: t('statusNeedsClarification'),
          statusOptional: t('statusOptional'),
          companyNameLabel: t('companyNameLabel'),
          companyNamePlaceholder: t('companyNamePlaceholder'),
          confirmAndCreateProject: t('confirmAndCreateProject'),
          openLinkedProject: t('openLinkedProject'),
          generateBlueprint: t('generateBlueprint'),
          viewBlueprint: t('viewBlueprint'),
          newSession: t('newSession'),
          feeNote: t('feeNote'),
          modeConversation: t('modeConversation'),
          modeBlueprint: t('modeBlueprint'),
          modeInsights: t('modeInsights'),
          toggleRailHide: t('toggleRailHide'),
          toggleRailShow: t('toggleRailShow'),
          whyDoesThisMatter: t('whyDoesThisMatter'),
          affectedDecisions: t('affectedDecisions'),
          mandatoryTag: t('mandatoryTag'),
          optionalTag: t('optionalTag'),
          actionExplain: t('actionExplain'),
          actionAlternatives: t('actionAlternatives'),
          actionCompare: t('actionCompare'),
          actionHelpDecide: t('actionHelpDecide'),
          editMessage: t('editMessage'),
          saveAndRegenerate: t('saveAndRegenerate'),
          keepPrevious: t('keepPrevious'),
          acceptNew: t('acceptNew'),
          showAllFields: t('showAllFields'),
          hideEmptyFields: t('hideEmptyFields'),
          industrySpecsHeading: t('industrySpecsHeading'),
          dependenciesLabel: t('dependenciesLabel'),
          executionSequential: t('executionSequential'),
          executionParallel: t('executionParallel'),
          fulfillmentSingleOrMulti: t('fulfillmentSingleOrMulti'),
          fulfillmentSingle: t('fulfillmentSingle'),
          fulfillmentMulti: t('fulfillmentMulti'),
          historyHeading: t('historyHeading'),
          historyEmpty: t('historyEmpty'),
          provenanceConfirmed: t('provenanceConfirmed'),
          provenanceSuggested: t('provenanceSuggested'),
          provenanceInferred: t('provenanceInferred'),
          provenanceDocument: t('provenanceDocument'),
          provenanceNeedsConfirm: t('provenanceNeedsConfirm'),
          docReadinessLabel: t('docReadinessLabel'),
          criticalReqsReady: t('criticalReqsReady'),
          criticalReqsPending: t('criticalReqsPending'),
          injectionWarning: t('injectionWarning'),
          insightsHeading: t('insightsHeading'),
          insightsSubtitle: t('insightsSubtitle'),
          insightsEmpty: t('insightsEmpty'),
          aiRecommendationBadge: t('aiRecommendationBadge'),
          whyItMattersLabel: t('whyItMattersLabel'),
          evidenceLabel: t('evidenceLabel'),
          recommendedActionLabel: t('recommendedActionLabel'),
          askConsultantAction: t('askConsultantAction'),
          inspectBlueprintAction: t('inspectBlueprintAction'),
          severityCritical: t('severityCritical'),
          severityHigh: t('severityHigh'),
          severityMedium: t('severityMedium'),
          severityLow: t('severityLow'),
          capturedSummaryHeading: t('capturedSummaryHeading'),
          openFullBlueprint: t('openFullBlueprint'),
          openAllInsights: t('openAllInsights'),
          industryLabels: {
            general: t('industryLabels.general'),
            manufacturing: t('industryLabels.manufacturing'),
            software: t('industryLabels.software'),
            construction: t('industryLabels.construction'),
            food: t('industryLabels.food'),
            retail: t('industryLabels.retail'),
            services: t('industryLabels.services')
          },
          sections: {
            overview: t('sections.overview'),
            productOrService: t('sections.productOrService'),
            budgetAndResources: t('sections.budgetAndResources'),
            executionRequirements: t('sections.executionRequirements'),
            timeline: t('sections.timeline'),
            additionalInfo: t('sections.additionalInfo')
          },
          fields: {
            objective: t('fields.objective'),
            businessType: t('fields.businessType'),
            industry: t('fields.industry'),
            targetMarket: t('fields.targetMarket'),
            location: t('fields.location'),
            description: t('fields.description'),
            categories: t('fields.categories'),
            technicalSpecs: t('fields.technicalSpecs'),
            qualityExpectations: t('fields.qualityExpectations'),
            customization: t('fields.customization'),
            estimatedBudget: t('fields.estimatedBudget'),
            availableResources: t('fields.availableResources'),
            budgetAllocation: t('fields.budgetAllocation'),
            financialConstraints: t('fields.financialConstraints'),
            requiredServices: t('fields.requiredServices'),
            requiredSuppliers: t('fields.requiredSuppliers'),
            productionRequirements: t('fields.productionRequirements'),
            operationalRequirements: t('fields.operationalRequirements'),
            dependencies: t('fields.dependencies'),
            expectedLaunchDate: t('fields.expectedLaunchDate'),
            deliveryDates: t('fields.deliveryDates'),
            milestones: t('fields.milestones'),
            preferences: t('fields.preferences'),
            constraints: t('fields.constraints'),
            risks: t('fields.risks'),
            unresolvedDecisions: t('fields.unresolvedDecisions')
          }
        }}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/discover/[sessionId]');
