'use server';

import { unstable_rethrow } from 'next/navigation';
import { and, count, eq } from 'drizzle-orm';
import { assistBuyerProject } from '@blinkera/ai/buyer-assistant';
import { extractDocumentText } from '@blinkera/ai/multimodal';
import { draftProviderProposal } from '@blinkera/ai/proposal-draft';
import { runResearchAgent } from '@blinkera/ai/research';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  authorizeDiscoveryResearch,
  gatherAndStoreResearch,
  getBuyerProjectAssistContext,
  getProviderProposalDraftContext,
  MAX_RESEARCH_QUERY_LENGTH,
  recordAiUserFeedback,
  saveProviderProposalDraft,
  uploadDiscoveryDocument,
  upsertAiMemoryItem
} from '@blinkera/database/ai-platform';
import { getMatchedOpportunityForProvider } from '@blinkera/database/opportunities';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import {
  opportunities,
  projectRequirements,
  providerProfileCapabilities,
  providerProfiles
} from '@blinkera/database/schema';
import { safeAiFeedbackReturnTo } from '@/lib/server/ai-feedback-redirect';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

export async function uploadDiscoveryDocumentAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    return;
  }
  if (access.status !== 'ready') {
    await redirectLocalized('/account');
    return;
  }
  const sessionId = formString(formData, 'sessionId');
  const fileName = formString(formData, 'fileName') || 'notes.txt';
  const mimeType = formString(formData, 'mimeType') || 'text/plain';
  const content = formString(formData, 'content');
  if (!sessionId || content.trim().length < 1) {
    await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Paste document text to extract.'));
    return;
  }
  try {
    const extraction = extractDocumentText({
      fileName,
      mimeType,
      content
    });
    const result = await uploadDiscoveryDocument(database(), {
      userId: access.userId,
      sessionId,
      fileName,
      mimeType,
      extraction: {
        adapter: extraction.adapter,
        extractedText: extraction.extractedText,
        reviewStatus: extraction.reviewStatus
      }
    });
    if (result.status !== 'ok') {
      await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Upload not allowed for this session.'));
      return;
    }
    await redirectLocalized(`/discover/${sessionId}?notice=` + encodeURIComponent('Document stored for review.'));
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.document_upload_failed', 'customer', error);
    await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not store document.'));
  }
}

export async function runDiscoveryResearchAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    return;
  }
  if (access.status !== 'ready') {
    await redirectLocalized('/account');
    return;
  }
  const sessionId = formString(formData, 'sessionId');
  const query = formString(formData, 'query').trim();
  if (!sessionId || query.length < 4) {
    await redirectLocalized(`/discover/${encodeURIComponent(sessionId)}?error=` + encodeURIComponent('Enter a research query.'));
    return;
  }
  if (query.length > MAX_RESEARCH_QUERY_LENGTH) {
    await redirectLocalized(`/discover/${encodeURIComponent(sessionId)}?error=` + encodeURIComponent(`Research queries must be ${MAX_RESEARCH_QUERY_LENGTH} characters or fewer.`));
    return;
  }
  try {
    const permitted = await authorizeDiscoveryResearch(database(), {
      userId: access.userId,
      sessionId
    });
    if (permitted.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Research not allowed.'));
      return;
    }
    const research = await runResearchAgent({ query });
    const result = await gatherAndStoreResearch(database(), {
      userId: access.userId,
      sessionId,
      query,
      research: {
        adapter: research.adapter,
        summary: research.summary,
        estimatedCostUsd: research.estimatedCostUsd,
        sources: research.sources
      }
    });
    if (result.status !== 'ok') {
      await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Research not allowed.'));
      return;
    }
    await upsertAiMemoryItem(database(), {
      userId: access.userId,
      scopeKind: 'discovery_session',
      scopeId: sessionId,
      key: 'last_research_summary',
      value: { summary: result.research.summary, adapter: result.research.adapter },
      source: 'ai_inferred'
    });
    await redirectLocalized(`/discover/${sessionId}?notice=` + encodeURIComponent('Research notes stored with honesty labels.'));
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.research_failed', 'customer', error);
    await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not run research.'));
  }
}

export async function submitAiFeedbackAction(formData: FormData) {
  const access = await readActiveOrganization();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    return;
  }
  const targetKind = formString(formData, 'targetKind');
  const targetId = formString(formData, 'targetId');
  const helpfulRaw = formString(formData, 'helpful');
  const comment = formString(formData, 'comment');
  const returnTo = safeAiFeedbackReturnTo(formString(formData, 'returnTo'));
  if (!targetKind || !targetId) {
    await redirectLocalized(`${returnTo}?error=` + encodeURIComponent('Missing feedback target.'));
    return;
  }
  if (
    targetKind.length > 40
    || targetId.length > 80
    || comment.length > 1000
    || (helpfulRaw !== '' && helpfulRaw !== '1' && helpfulRaw !== '0')
  ) {
    await redirectLocalized(`${returnTo}?error=` + encodeURIComponent('Invalid feedback.'));
    return;
  }
  try {
    const result = await recordAiUserFeedback(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      targetKind,
      targetId,
      helpful: helpfulRaw === '1' ? true : helpfulRaw === '0' ? false : null,
      comment
    });
    if (result.status !== 'ok') {
      await redirectLocalized(`${returnTo}?error=` + encodeURIComponent('Could not record feedback.'));
      return;
    }
    await redirectLocalized(`${returnTo}?notice=` + encodeURIComponent('Feedback recorded.'));
  } catch (error) {
    unstable_rethrow(error);
    logServerError('ai.feedback_failed', 'customer', error);
    await redirectLocalized(`${returnTo}?error=` + encodeURIComponent('Could not record feedback.'));
  }
}

export async function generateBuyerAssistAction(formData: FormData) {
  const access = await readActiveOrganization();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    return;
  }
  const projectId = formString(formData, 'projectId');
  if (!projectId) {
    await redirectLocalized('/projects?error=' + encodeURIComponent('Missing project.'));
    return;
  }
  try {
    const db = database();
    const context = await getBuyerProjectAssistContext(db, {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
    });
    if (context.status !== 'ok') {
      await redirectLocalized(`/projects/${encodeURIComponent(projectId)}?error=` + encodeURIComponent('Project not found.'));
      return;
    }
    const project = context.project;
    const [reqCount] = await db.select({ value: count() }).from(projectRequirements).where(eq(projectRequirements.projectId, projectId));
    const [publishedCount] = await db
      .select({ value: count() })
      .from(opportunities)
      .where(and(eq(opportunities.projectId, projectId), eq(opportunities.status, 'published')));
    const recommendations = await listCustomerRecommendations(db, {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId,
      limit: 20
    });
    const shortlisted = recommendations.status === 'ok' ? recommendations.rows : [];
    const assist = await assistBuyerProject({
      projectName: project.name,
      projectStatus: project.status,
      objective: project.objective,
      budget: project.budget,
      shortlistedCount: shortlisted.length,
      publishedOpportunityCount: Number(publishedCount?.value ?? 0),
      requirementCount: Number(reqCount?.value ?? 0),
      recommendationSummaries: shortlisted.slice(0, 5).map((row) => row.shortlistReason || row.summary)
    }, { organizationId: access.organizationId, projectId });

    const currentContext = await getBuyerProjectAssistContext(db, {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
    });
    if (currentContext.status !== 'ok') {
      await redirectLocalized(`/projects/${encodeURIComponent(projectId)}?error=` + encodeURIComponent('Project not found.'));
      return;
    }

    await upsertAiMemoryItem(db, {
      userId: access.userId,
      scopeKind: 'project',
      scopeId: projectId,
      key: 'buyer_assist_latest',
      value: assist,
      source: 'ai_inferred',
      organizationId: access.organizationId,
      projectId
    });

    await redirectLocalized(`/projects/${projectId}?notice=` + encodeURIComponent('Buyer AI guidance refreshed.'));
  } catch (error) {
    unstable_rethrow(error);
    logServerError('buyer.assist_failed', 'customer', error);
    await redirectLocalized(`/projects/${projectId}?error=` + encodeURIComponent('Could not generate buyer guidance.'));
  }
}

export async function generateProviderProposalDraftAction(formData: FormData) {
  const access = await readActiveOrganization();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    return;
  }
  const opportunityId = formString(formData, 'opportunityId');
  if (!opportunityId) {
    await redirectLocalized('/opportunities?error=' + encodeURIComponent('Missing opportunity.'));
    return;
  }
  try {
    const db = database();
    const matched = await getMatchedOpportunityForProvider(db, {
      userId: access.userId,
      organizationId: access.organizationId,
      opportunityId
    });
    if (matched.status !== 'ok') {
      await redirectLocalized(`/opportunities/${opportunityId}?error=` + encodeURIComponent('Opportunity not available.'));
      return;
    }

    const [profile] = await db
      .select({
        serviceArea: providerProfiles.serviceArea,
        legalName: providerProfiles.legalName
      })
      .from(providerProfiles)
      .where(eq(providerProfiles.organizationId, access.organizationId))
      .limit(1);
    const caps = await db
      .select({ capability: providerProfileCapabilities.capability })
      .from(providerProfileCapabilities)
      .where(eq(providerProfileCapabilities.organizationId, access.organizationId));

    const draftAccess = {
      userId: access.userId,
      organizationId: access.organizationId,
      opportunityId
    };
    const context = await getProviderProposalDraftContext(db, draftAccess);
    if (context.status !== 'ok') {
      await redirectLocalized(`/opportunities/${encodeURIComponent(opportunityId)}?error=` + encodeURIComponent('Opportunity not available.'));
      return;
    }

    const draft = await draftProviderProposal({
      opportunityTitle: matched.opportunity.title,
      publicBrief: matched.opportunity.publicBrief,
      categorySlug: matched.opportunity.categorySlug,
      providerDisplayName: profile?.legalName || 'Provider',
      providerServiceArea: profile?.serviceArea ?? '',
      providerCapabilities: caps.map((row) => row.capability),
      projectBudgetNote: context.disclosedBudget
    }, { organizationId: access.organizationId });

    const saved = await saveProviderProposalDraft(db, {
      ...draftAccess,
      draft,
      disclosedBudget: context.disclosedBudget
    });
    if (saved.status !== 'ok') {
      await redirectLocalized(`/opportunities/${encodeURIComponent(opportunityId)}?error=` + encodeURIComponent('Opportunity not available.'));
      return;
    }

    await redirectLocalized(`/opportunities/${opportunityId}?notice=` + encodeURIComponent('AI proposal draft ready for edit.'));
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.proposal_draft_failed', 'provider', error);
    await redirectLocalized(`/opportunities/${opportunityId}?error=` + encodeURIComponent('Could not draft proposal.'));
  }
}
