'use server';

import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  prepareOpportunityFromProject,
  publishOpportunity
} from '@blinkera/database/opportunities';
import {
  evaluateProposalForOps,
  shortlistProposalForOps
} from '@blinkera/database/proposals';
import {
  createCommissionPolicyForOps,
  postCommissionLedgerForAgreement
} from '@blinkera/database/commerce';
import {
  createAgreementDraftForOps,
  openNegotiationThreadForOps,
  postPlatformNegotiationMessage,
  recordAgreementForOps
} from '@blinkera/database/negotiations';
import { readVerifiedAccount } from './organization-session';
import { logServerError } from './logger';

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
    const result = await prepareOpportunityFromProject(database(), {
      userId: access.userId,
      projectId,
      title: formString(formData, 'title') || undefined,
      publicBrief: formString(formData, 'publicBrief') || undefined,
      categorySlug: formString(formData, 'categorySlug') || undefined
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
      await redirectLocalized(`/admin/opportunities/${result.opportunity.id}?notice=${encodeURIComponent('Draft opportunity prepared. It is not published yet.')}`);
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
      await redirectLocalized(`${path}?notice=${encodeURIComponent(`Opportunity published. ${result.matchCount} eligible provider match(es) stored.`)}`);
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
    const result = await evaluateProposalForOps(database(), {
      userId: access.userId,
      proposalId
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

  try {
    const result = await shortlistProposalForOps(database(), {
      userId: access.userId,
      proposalId,
      reason: formString(formData, 'reason')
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

  try {
    const result = await openNegotiationThreadForOps(database(), {
      userId: access.userId,
      proposalId,
      openingMessage: formString(formData, 'openingMessage')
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

  try {
    const result = await postPlatformNegotiationMessage(database(), {
      userId: access.userId,
      threadId: formString(formData, 'threadId'),
      body: formString(formData, 'body')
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

export async function createAgreementDraftAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/admin/proposals/${proposalId}`;
  const access = await requirePlatformUser(path);

  try {
    const result = await createAgreementDraftForOps(database(), {
      userId: access.userId,
      proposalId,
      title: formString(formData, 'title'),
      scopeSummary: formString(formData, 'scopeSummary'),
      commercialTerms: formString(formData, 'commercialTerms')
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

  try {
    const result = await recordAgreementForOps(database(), {
      userId: access.userId,
      agreementId: formString(formData, 'agreementId')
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
    if (result.status === 'recorded') {
      await redirectWithMessage(path, 'notice', 'flash.agreementRecorded');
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
    const result = await createCommissionPolicyForOps(database(), {
      userId: access.userId,
      name: formString(formData, 'name'),
      kind: kind === 'fixed' ? 'fixed' : 'percentage',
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
