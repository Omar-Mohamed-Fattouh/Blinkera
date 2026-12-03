'use server';

import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { proposalInputSchema, proposalSubmitSchema } from '@blinkera/contracts/proposals';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  submitProposal,
  upsertProposalDraft,
  withdrawProposal
} from '@blinkera/database/proposals';
import { postProviderNegotiationMessage } from '@blinkera/database/negotiations';
import {
  postProviderNegotiationViaMarketplaceApi,
  submitProposalViaMarketplaceApi,
  upsertProposalDraftViaMarketplaceApi,
  withdrawProposalViaMarketplaceApi
} from './marketplace-api';
import { readActiveOrganization } from './organization-session';
import { logServerError } from './logger';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}



function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

async function requireOrganization(path: string) {
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
  }
  if (access.status !== 'ready') {
    await redirectWithMessage(path, 'error', 'flash.orgRequired');
  }
  if (access.status !== 'ready') {
    throw new Error('Expected ready workspace access after redirect.');
  }
  return access;
}

export async function saveProposalDraftAction(formData: FormData) {
  const opportunityId = formString(formData, 'opportunityId');
  const path = `/opportunities/${opportunityId}`;
  const access = await requireOrganization(path);
  const parsed = proposalInputSchema.safeParse({
    opportunityId,
    title: formString(formData, 'title'),
    summary: formString(formData, 'summary'),
    priceAmount: formString(formData, 'priceAmount'),
    currency: formString(formData, 'currency') || 'EGP',
    deliveryTimeline: formString(formData, 'deliveryTimeline'),
    commercialTerms: formString(formData, 'commercialTerms')
  });
  if (!parsed.success) {
    await redirectWithMessage(path, 'error', parsed.error.issues[0]?.message ?? 'Check the proposal fields.');
    throw new Error('Invalid form input.');
  }

  try {
    const nest = await upsertProposalDraftViaMarketplaceApi(parsed.data);
    if (nest.status === 'saved') {
      await redirectWithMessage(`/proposals/${nest.proposalId}`, 'notice', 'flash.proposalDraftSaved');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.proposalMatchRequired');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.proposalSaveInvalid');
    }

    const result = await upsertProposalDraft(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      ...parsed.data
    });
    if (result.status === 'forbidden' || result.status === 'not_authorized') {
      await redirectWithMessage(path, 'error', 'flash.proposalMatchRequired');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.proposalSaveInvalid');
    }
    if (result.status === 'saved') {
      await redirectWithMessage(`/proposals/${result.proposalId}`, 'notice', 'flash.proposalDraftSaved');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.save_failed', 'proposals', error);
    await redirectWithMessage(path, 'error', 'flash.proposalSaveFailed');
  }
}

export async function submitProposalAction(formData: FormData) {
  const parsed = proposalSubmitSchema.safeParse({
    proposalId: formString(formData, 'proposalId')
  });
  const proposalId = parsed.success ? parsed.data.proposalId : formString(formData, 'proposalId');
  const path = `/proposals/${proposalId}`;
  const access = await requireOrganization(path);
  if (!parsed.success) {
    await redirectWithMessage(path, 'error', 'flash.proposalChoose');
    throw new Error('Invalid form input.');
  }

  try {
    const nest = await submitProposalViaMarketplaceApi({ proposalId: parsed.data.proposalId });
    if (nest.status === 'submitted') {
      await redirectWithMessage(path, 'notice', 'flash.proposalSubmitted');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage('/opportunities', 'error', 'flash.proposalSubmitForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/proposals', 'error', 'flash.proposalNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.proposalSubmitInvalid');
    }

    const result = await submitProposal(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      proposalId: parsed.data.proposalId
    });
    if (result.status === 'forbidden' || result.status === 'not_authorized') {
      await redirectWithMessage('/opportunities', 'error', 'flash.proposalSubmitForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/proposals', 'error', 'flash.proposalNotFound');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.proposalSubmitInvalid');
    }
    await redirectWithMessage(path, 'notice', 'flash.proposalSubmitted');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.submit_failed', 'proposals', error);
    await redirectWithMessage(path, 'error', 'flash.proposalSubmitFailed');
  }
}

export async function withdrawProposalAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/proposals/${proposalId}`;
  const access = await requireOrganization(path);

  try {
    const nest = await withdrawProposalViaMarketplaceApi({ proposalId });
    if (nest.status === 'withdrawn') {
      await redirectWithMessage(path, 'notice', 'flash.proposalWithdrawn');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage('/proposals', 'error', 'flash.proposalWithdrawForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/proposals', 'error', 'flash.proposalNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.proposalWithdrawInvalid');
    }

    const result = await withdrawProposal(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      proposalId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/proposals', 'error', 'flash.proposalWithdrawForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/proposals', 'error', 'flash.proposalNotFound');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.proposalWithdrawInvalid');
    }
    await redirectWithMessage(path, 'notice', 'flash.proposalWithdrawn');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.withdraw_failed', 'proposals', error);
    await redirectWithMessage(path, 'error', 'flash.proposalWithdrawFailed');
  }
}

export async function postProviderNegotiationAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/proposals/${proposalId}`;
  const access = await requireOrganization(path);
  const threadId = formString(formData, 'threadId');
  const body = formString(formData, 'body');

  try {
    const nest = await postProviderNegotiationViaMarketplaceApi({
      proposalId,
      threadId,
      body
    });
    if (nest.status === 'posted') {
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

    const result = await postProviderNegotiationMessage(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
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
    logServerError('negotiation.provider_post_failed', 'proposals', error);
    await redirectWithMessage(path, 'error', 'flash.negotiationFailed');
  }
}
