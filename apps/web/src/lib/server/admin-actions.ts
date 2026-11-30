'use server';

import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  prepareOpportunityFromProject,
  publishOpportunity
} from '@blinkera/database/opportunities';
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
    await redirectWithMessage(path, 'error', 'Sign in with a verified account before using administration.');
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
      await redirectWithMessage(path, 'error', 'Platform staff membership is required to prepare opportunities.');
    }
    if (result.status === 'invalid_project') {
      await redirectWithMessage(path, 'error', 'Only approved projects can become opportunities.');
    }
    if (result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'An opportunity already exists for that project.');
    }
    if (result.status === 'created') {
      await redirectLocalized(`/admin/opportunities/${result.opportunity.id}?notice=${encodeURIComponent('Draft opportunity prepared. It is not published yet.')}`);
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('opportunity.prepare_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'The opportunity could not be prepared.');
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
      await redirectWithMessage('/admin', 'error', 'Platform staff membership is required to publish opportunities.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/admin/opportunities', 'error', 'That opportunity was not found.');
    }
    if (result.status === 'missing_category') {
      await redirectWithMessage(path, 'error', 'Set a category before publishing so providers can be matched.');
    }
    if (result.status === 'invalid_project' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'Only a draft opportunity on an approved project can be published.');
    }
    if (result.status === 'published') {
      await redirectLocalized(`${path}?notice=${encodeURIComponent(`Opportunity published. ${result.matchCount} eligible provider match(es) stored.`)}`);
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('opportunity.publish_failed', 'admin', error);
    await redirectWithMessage(path, 'error', 'The opportunity could not be published.');
  }
}
