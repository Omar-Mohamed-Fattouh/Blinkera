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
    await redirectWithMessage(path, 'error', 'Select a verified account and an active organization before continuing.');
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
    const result = await upsertProposalDraft(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      ...parsed.data
    });
    if (result.status === 'forbidden' || result.status === 'not_authorized') {
      await redirectWithMessage(path, 'error', 'You can only propose on opportunities matched to this organization.');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'That proposal cannot be saved in the current status.');
    }
    if (result.status === 'saved') {
      await redirectLocalized(`/proposals/${result.proposalId}?notice=${encodeURIComponent('Proposal draft saved.')}`);
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.save_failed', 'proposals', error);
    await redirectWithMessage(path, 'error', 'The proposal could not be saved.');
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
    await redirectWithMessage(path, 'error', 'Choose a valid proposal.');
    throw new Error('Invalid form input.');
  }

  try {
    const result = await submitProposal(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      proposalId: parsed.data.proposalId
    });
    if (result.status === 'forbidden' || result.status === 'not_authorized') {
      await redirectWithMessage('/opportunities', 'error', 'You cannot submit that proposal.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/proposals', 'error', 'That proposal was not found.');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'Only a draft proposal can be submitted.');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Proposal submitted for Blinkera review.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.submit_failed', 'proposals', error);
    await redirectWithMessage(path, 'error', 'The proposal could not be submitted.');
  }
}

export async function withdrawProposalAction(formData: FormData) {
  const proposalId = formString(formData, 'proposalId');
  const path = `/proposals/${proposalId}`;
  const access = await requireOrganization(path);

  try {
    const result = await withdrawProposal(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      proposalId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/proposals', 'error', 'You cannot withdraw that proposal.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/proposals', 'error', 'That proposal was not found.');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'Withdrawal is not available for this proposal status.');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Proposal withdrawn.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('proposal.withdraw_failed', 'proposals', error);
    await redirectWithMessage(path, 'error', 'The proposal could not be withdrawn.');
  }
}
