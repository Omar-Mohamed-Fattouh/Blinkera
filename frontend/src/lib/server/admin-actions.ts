'use server';

import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  prepareOpportunityFromProject,
  publishOpportunity
} from '@blinkera/database/opportunities';
import { evaluateProposalWithAi } from '@blinkera/ai/proposal-evaluation';
import {
  evaluateProposalForOps,
  prepareProposalEvaluationForOps,
  shortlistProposalForOps,
  type ProposalEvaluationDraft
} from '@blinkera/database/proposals';
import {
  cancelRequirementForOps,
  createRequirementForOps,
  rejectRequirementForOps,
  requestRequirementClarificationForOps,
  updateRequirementForOps
} from '@blinkera/database/requirements';
import {
  createCommissionPolicyForOps,
  postCommissionLedgerForAgreement
} from '@blinkera/database/commerce';
import {
  closeNegotiationThreadForOps,
  createAgreementDraftForOps,
  openNegotiationThreadForOps,
  postPlatformNegotiationMessage,
  recordAgreementForOps
} from '@blinkera/database/negotiations';
import { updatePlatformMemberRole } from '@blinkera/database/platform-admin';
import { reviewProviderVerificationDocument } from '@blinkera/database/provider-documents';
import {
  cancelRequirementViaMarketplaceApi,
  clarifyRequirementViaMarketplaceApi,
  closeOpsNegotiationViaMarketplaceApi,
  createOpsAgreementDraftViaMarketplaceApi,
  createRequirementViaMarketplaceApi,
  evaluateOpsProposalViaMarketplaceApi,
  openOpsNegotiationViaMarketplaceApi,
  postOpsNegotiationMessageViaMarketplaceApi,
  prepareOpportunityViaMarketplaceApi,
  publishOpportunityViaMarketplaceApi,
  recordOpsAgreementViaMarketplaceApi,
  rejectRequirementViaMarketplaceApi,
  shortlistOpsProposalViaMarketplaceApi,
  updateRequirementViaMarketplaceApi
} from './marketplace-api';
import { readVerifiedAccount } from './organization-session';
import { logServerError } from './logger';
import { getTranslations } from 'next-intl/server';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}



function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

async function requirePlatformUser(path: string) {
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
  }
  if (access.status !== 'ready') {
    await redirectWithMessage(path, 'error', 'flash.adminVerifiedRequired');
  }
  if (access.status !== 'ready') {
    throw new Error('Expected verified account access after redirect.');
  }
  return access;
}

export async function prepareOpportunityAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = '/admin';
  const access = await requirePlatformUser(path);

  try {
    const requirementId = formString(formData, 'requirementId');
    const title = formString(formData, 'title') || undefined;
    const publicBrief = formString(formData, 'publicBrief') || undefined;
    const categorySlug = formString(formData, 'categorySlug') || undefined;

    const nest = await prepareOpportunityViaMarketplaceApi({
      projectId,
      requirementId: requirementId || undefined,
      title,
      publicBrief,
      categorySlug
    });
    if (nest.status === 'created') {
      await redirectWithMessage(
        `/admin/opportunities/${nest.opportunityId}`,
        'notice',
        'flash.adminPrepareCreated'
      );
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.adminPrepareForbidden');
    }
    if (nest.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.adminPrepareConflict');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.adminPrepareInvalidProject');
    }

    const result = await prepareOpportunityFromProject(database(), {
      userId: access.userId,
      projectId,
      requirementId: requirementId || undefined,
      title,
      publicBrief,
      categorySlug
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.adminPrepareForbidden');
    }
    if (result.status === 'invalid_project') {
      await redirectWithMessage(path, 'error', 'flash.adminPrepareInvalidProject');
    }
    if (result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.adminPrepareConflict');
    }
    if (result.status === 'created') {
      await redirectWithMessage(
        `/admin/opportunities/${result.opportunity.id}`,
        'notice',
        'flash.adminPrepareCreated'
      );
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('opportunity.prepare_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.adminPrepareFailed');
  }
}

export async function publishOpportunityAction(formData: FormData) {
  const opportunityId = formString(formData, 'opportunityId');
  const path = `/admin/opportunities/${opportunityId}`;
  const access = await requirePlatformUser(path);

  try {
    const nest = await publishOpportunityViaMarketplaceApi({ opportunityId });
    if (nest.status === 'published') {
      const t = await getTranslations('Flash');
      await redirectWithMessage(
        path,
        'notice',
        t('adminPublishSuccessWithCount', { count: nest.matchCount })
      );
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage('/admin', 'error', 'flash.adminPublishForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/admin/opportunities', 'error', 'flash.adminOpportunityNotFound');
    }
    if (nest.status === 'missing_category') {
      await redirectWithMessage(path, 'error', 'flash.adminPublishMissingCategory');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.adminPublishInvalid');
    }

    const result = await publishOpportunity(database(), {
      userId: access.userId,
      opportunityId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/admin', 'error', 'flash.adminPublishForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/admin/opportunities', 'error', 'flash.adminOpportunityNotFound');
    }
    if (result.status === 'missing_category') {
      await redirectWithMessage(path, 'error', 'flash.adminPublishMissingCategory');
    }
    if (result.status === 'invalid_project' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.adminPublishInvalid');
    }
    if (result.status === 'published') {
      const t = await getTranslations('Flash');
      await redirectWithMessage(
        path,
        'notice',
        t('adminPublishSuccessWithCount', { count: result.matchCount })
      );
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('opportunity.publish_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.adminPublishFailed');
  }
}

export async function evaluateProposalAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);

  try {
    const nest = await evaluateOpsProposalViaMarketplaceApi({ proposalId });
    if (nest.status === 'ok') {
      await redirectWithMessage(path, 'notice', 'flash.proposalEvaluated');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalEvaluateForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.proposalEvaluateInvalid');
    }

    const prepared = await prepareProposalEvaluationForOps(database(), {
      userId: access.userId,
      proposalId
    });
    if (prepared.status === 'forbidden') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalEvaluateForbidden');
    }
    if (prepared.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (prepared.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.proposalEvaluateInvalid');
    }
    if (prepared.status !== 'ready') {
      return;
    }

    const scored = await evaluateProposalWithAi(prepared.scoreInput, {
      organizationId: prepared.organizationId
    }).catch(() => null);

    const evaluationDraft: ProposalEvaluationDraft | null = scored
      ? {
          adapter: scored.adapter,
          totalScore: scored.totalScore,
          criteria: scored.criteria,
          risks: scored.risks,
          summary: scored.summary,
          fallbackReason: scored.fallbackReason
        }
      : null;

    const result = await evaluateProposalForOps(database(), {
      userId: access.userId,
      proposalId,
      evaluationDraft
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalEvaluateForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.proposalEvaluateInvalid');
    }
    if (result.status === 'evaluated') {
      await redirectWithMessage(path, 'notice', 'flash.proposalEvaluated');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.evaluate_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.proposalEvaluateFailed');
  }
}

export async function shortlistProposalAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);
  const reason = formString(formData, 'reason');

  try {
    const nest = await shortlistOpsProposalViaMarketplaceApi({ proposalId, reason });
    if (nest.status === 'ok') {
      await redirectWithMessage(path, 'notice', 'flash.proposalShortlisted');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalShortlistForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.proposalShortlistReason');
    }

    const result = await shortlistProposalForOps(database(), {
      userId: access.userId,
      proposalId,
      reason
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalShortlistForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (result.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.proposalShortlistReason');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.proposalShortlistInvalid');
    }
    if (result.status === 'shortlisted') {
      await redirectWithMessage(path, 'notice', 'flash.proposalShortlisted');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.shortlist_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.proposalShortlistFailed');
  }
}

export async function openNegotiationAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);
  const openingMessage = formString(formData, 'openingMessage');

  try {
    const nest = await openOpsNegotiationViaMarketplaceApi({ proposalId, openingMessage });
    if (nest.status === 'ok' || nest.status === 'conflict') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationOpened');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.negotiationForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }

    const result = await openNegotiationThreadForOps(database(), {
      userId: access.userId,
      proposalId,
      openingMessage
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.negotiationForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }
    if (result.status === 'conflict' || result.status === 'opened') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationOpened');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('negotiation.open_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.negotiationFailed');
  }
}

export async function postNegotiationMessageAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);
  const threadId = formString(formData, 'threadId');
  const body = formString(formData, 'body');

  try {
    const nest = await postOpsNegotiationMessageViaMarketplaceApi({
      proposalId,
      threadId,
      body
    });
    if (nest.status === 'ok') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationPosted');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.negotiationForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.negotiationNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }

    const result = await postPlatformNegotiationMessage(database(), {
      userId: access.userId,
      threadId,
      body
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.negotiationForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.negotiationNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }
    if (result.status === 'posted') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationPosted');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('negotiation.post_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.negotiationFailed');
  }
}

export async function closeNegotiationAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);
  const threadId = formString(formData, 'threadId');

  try {
    const nest = await closeOpsNegotiationViaMarketplaceApi({
      proposalId,
      threadId
    });
    if (nest.status === 'ok') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationClosed');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.negotiationForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.negotiationNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }

    const result = await closeNegotiationThreadForOps(database(), {
      userId: access.userId,
      proposalId,
      threadId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.negotiationForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.negotiationNotFound');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }
    if (result.status === 'closed') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationClosed');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('negotiation.close_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.negotiationFailed');
  }
}

export async function createAgreementDraftAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);
  const title = formString(formData, 'title');
  const scopeSummary = formString(formData, 'scopeSummary');
  const commercialTerms = formString(formData, 'commercialTerms');

  try {
    const nest = await createOpsAgreementDraftViaMarketplaceApi({
      proposalId,
      title,
      scopeSummary,
      commercialTerms
    });
    if (nest.status === 'ok') {
      await redirectWithMessage(path, 'notice', 'flash.agreementDrafted');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.agreementForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.agreementInvalid');
    }

    const result = await createAgreementDraftForOps(database(), {
      userId: access.userId,
      proposalId,
      title,
      scopeSummary,
      commercialTerms
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.agreementForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/admin/proposals', 'error', 'flash.proposalNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.agreementInvalid');
    }
    if (result.status === 'created') {
      await redirectWithMessage(path, 'notice', 'flash.agreementDrafted');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('agreement.create_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.agreementFailed');
  }
}

export async function recordAgreementAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);
  const agreementId = formString(formData, 'agreementId');

  try {
    const nest = await recordOpsAgreementViaMarketplaceApi({ proposalId, agreementId });
    if (nest.status === 'ok') {
      await redirectWithMessage(path, 'notice', 'flash.agreementSentForApproval');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.agreementForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.agreementNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.agreementInvalid');
    }

    const result = await recordAgreementForOps(database(), {
      userId: access.userId,
      agreementId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.agreementForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.agreementNotFound');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.agreementInvalid');
    }
    if (result.status === 'pending_review') {
      await redirectWithMessage(path, 'notice', 'flash.agreementSentForApproval');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('agreement.record_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.agreementFailed');
  }
}

export async function createCommissionPolicyAction(formData: FormData) {
  const path = '/admin/commerce';
  const access = await requirePlatformUser(path);
  const kind = formString(formData, 'kind');

  try {
    const partyRaw = formString(formData, 'party');
    const result = await createCommissionPolicyForOps(database(), {
      userId: access.userId,
      name: formString(formData, 'name'),
      kind: kind === 'fixed' ? 'fixed' : 'percentage',
      party: partyRaw === 'customer' ? 'customer' : 'provider',
      percentageRate: formString(formData, 'percentageRate') || undefined,
      fixedAmount: formString(formData, 'fixedAmount') || undefined,
      currency: formString(formData, 'currency').toUpperCase() || 'EGP',
      categorySlug: formString(formData, 'categorySlug') || null
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.commerceForbidden');
    }
    if (result.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.commerceInvalid');
    }
    if (result.status === 'created') {
      await redirectWithMessage(path, 'notice', 'flash.commercePolicyCreated');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('commerce.policy_create_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.commerceFailed');
  }
}

export async function postCommissionLedgerAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);

  try {
    const result = await postCommissionLedgerForAgreement(database(), {
      userId: access.userId,
      agreementId: formString(formData, 'agreementId'),
      policyId: formString(formData, 'policyId') || undefined
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.commerceForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.agreementNotFound');
    }
    if (result.status === 'missing_policy') {
      await redirectWithMessage(path, 'error', 'flash.commerceMissingPolicy');
    }
    if (result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.commerceLedgerConflict');
    }
    if (
      result.status === 'invalid' ||
      result.status === 'invalid_transition' ||
      result.status === 'currency_mismatch'
    ) {
      await redirectWithMessage(path, 'error', 'flash.commerceInvalid');
    }
    if (result.status === 'posted') {
      await redirectWithMessage(path, 'notice', 'flash.commerceLedgerPosted');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('commerce.ledger_post_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.commerceFailed');
  }
}

export async function createRequirementAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = '/admin';
  const access = await requirePlatformUser(path);
  const title = formString(formData, 'title');
  const description = formString(formData, 'description');
  const categorySlug = formString(formData, 'categorySlug') || null;
  const priority = formString(formData, 'priority') || 'medium';
  const reason = formString(formData, 'reason');

  try {
    const nest = await createRequirementViaMarketplaceApi({
      projectId,
      title,
      description,
      categorySlug,
      priority,
      reason
    });
    if (nest.status === 'created') {
      await redirectWithMessage(path, 'notice', 'flash.requirementCreated');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }

    const result = await createRequirementForOps(database(), {
      userId: access.userId,
      projectId,
      title,
      description,
      categorySlug,
      priority,
      reason
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (result.status === 'invalid' || result.status === 'invalid_project') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }
    if (result.status === 'created') {
      await redirectWithMessage(path, 'notice', 'flash.requirementCreated');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('requirement.create_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.requirementFailed');
  }
}

export async function updateRequirementAction(formData: FormData) {
  const path = '/admin';
  const access = await requirePlatformUser(path);
  const requirementId = formString(formData, 'requirementId');
  const title = formString(formData, 'title');
  const description = formString(formData, 'description');
  const categorySlug = formString(formData, 'categorySlug') || null;
  const priority = formString(formData, 'priority') || 'medium';
  const reason = formString(formData, 'reason');

  try {
    const nest = await updateRequirementViaMarketplaceApi({
      requirementId,
      title,
      description,
      categorySlug,
      priority,
      reason
    });
    if (nest.status === 'updated') {
      await redirectWithMessage(path, 'notice', 'flash.requirementUpdated');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }

    const result = await updateRequirementForOps(database(), {
      userId: access.userId,
      requirementId,
      title,
      description,
      categorySlug,
      priority,
      reason
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }
    if (result.status === 'updated') {
      await redirectWithMessage(path, 'notice', 'flash.requirementUpdated');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('requirement.update_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.requirementFailed');
  }
}

export async function rejectRequirementAction(formData: FormData) {
  const path = '/admin';
  const access = await requirePlatformUser(path);
  const requirementId = formString(formData, 'requirementId');

  try {
    const nest = await rejectRequirementViaMarketplaceApi({ requirementId });
    if (nest.status === 'rejected') {
      await redirectWithMessage(path, 'notice', 'flash.requirementRejected');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (nest.status === 'conflict' || nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }

    const result = await rejectRequirementForOps(database(), {
      userId: access.userId,
      requirementId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (result.status === 'conflict' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }
    if (result.status === 'rejected') {
      await redirectWithMessage(path, 'notice', 'flash.requirementRejected');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('requirement.reject_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.requirementFailed');
  }
}

export async function cancelRequirementAction(formData: FormData) {
  const path = '/admin';
  const access = await requirePlatformUser(path);
  const requirementId = formString(formData, 'requirementId');

  try {
    const nest = await cancelRequirementViaMarketplaceApi({ requirementId });
    if (nest.status === 'cancelled') {
      await redirectWithMessage(path, 'notice', 'flash.requirementCancelled');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (nest.status === 'conflict' || nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }

    const result = await cancelRequirementForOps(database(), {
      userId: access.userId,
      requirementId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (result.status === 'conflict' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.requirementInvalid');
    }
    if (result.status === 'cancelled') {
      await redirectWithMessage(path, 'notice', 'flash.requirementCancelled');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('requirement.cancel_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.requirementFailed');
  }
}

export async function requestRequirementClarificationAction(formData: FormData) {
  const path = '/admin';
  const access = await requirePlatformUser(path);
  const requirementId = formString(formData, 'requirementId');
  const question = formString(formData, 'question');

  try {
    const nest = await clarifyRequirementViaMarketplaceApi({ requirementId, question });
    if (nest.status === 'requested') {
      await redirectWithMessage(path, 'notice', 'flash.clarificationRequested');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (nest.status === 'invalid' || nest.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.clarificationInvalid');
    }

    const result = await requestRequirementClarificationForOps(database(), {
      userId: access.userId,
      requirementId,
      question
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.requirementForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.requirementNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition' || result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.clarificationInvalid');
    }
    if (result.status === 'requested') {
      await redirectWithMessage(path, 'notice', 'flash.clarificationRequested');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('requirement.clarification_request_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.requirementFailed');
  }
}

export async function reviewProviderDocumentAction(formData: FormData) {
  const path = '/admin/verification';
  const access = await requirePlatformUser(path);
  const decisionRaw = formString(formData, 'decision');
  const decision = decisionRaw === 'accepted' || decisionRaw === 'rejected' ? decisionRaw : null;
  if (!decision) {
    await redirectWithMessage(path, 'error', 'Invalid verification decision.');
    return;
  }

  try {
    const result = await reviewProviderVerificationDocument(database(), {
      userId: access.userId,
      documentId: formString(formData, 'documentId'),
      decision,
      reviewNotes: formString(formData, 'reviewNotes')
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'Platform verification permission required.');
      return;
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'Document not found.');
      return;
    }
    if (result.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'Document is not reviewable.');
      return;
    }
    await redirectWithMessage(
      path,
      'notice',
      decision === 'accepted'
        ? 'Document accepted. Provider verification updated; listing unchanged.'
        : 'Document rejected. Listing unchanged.'
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('admin.provider_verify_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'Verification review failed.');
  }
}

export async function updatePlatformMemberRoleAction(formData: FormData) {
  const path = '/admin/platform';
  const access = await requirePlatformUser(path);
  const memberId = formString(formData, 'memberId');
  const nextRole = formString(formData, 'nextRole');
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(memberId) || !nextRole) {
    await redirectWithMessage(path, 'error', 'flash.platformRoleInvalid');
    return;
  }

  try {
    const result = await updatePlatformMemberRole(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      {
        userId: access.userId,
        memberId,
        nextRole
      }
    );
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.platformRoleForbidden');
      return;
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.platformRoleMissing');
      return;
    }
    if (result.status === 'last_owner') {
      await redirectWithMessage(path, 'error', 'flash.memberRemoveLastOwner');
      return;
    }
    if (result.status === 'invalid_role') {
      await redirectWithMessage(path, 'error', 'flash.platformRoleInvalid');
      return;
    }
    await redirectWithMessage(path, 'notice', 'flash.platformRoleUpdated');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('admin.platform_role_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'flash.platformRoleFailed');
  }
}
