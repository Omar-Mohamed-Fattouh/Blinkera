'use server';

import { unstable_rethrow } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { answerRequirementClarificationForCustomer } from '@blinkera/database/requirements';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { logServerError } from './logger';
import { readActiveOrganization } from './organization-session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

export async function answerRequirementClarificationAction(formData: FormData) {
  const path = '/clarifications';
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
  }
  if (access.status !== 'ready') {
    await redirectWithMessage(path, 'error', 'flash.orgRequired');
  }
  if (access.status !== 'ready') {
    throw new Error('Expected ready organization access after redirect.');
  }

  try {
    const result = await answerRequirementClarificationForCustomer(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      requirementId: formString(formData, 'requirementId'),
      answer: formString(formData, 'answer')
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage(path, 'error', 'flash.clarificationForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.clarificationNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.clarificationInvalid');
    }
    if (result.status === 'answered') {
      await redirectWithMessage(path, 'notice', 'flash.clarificationAnswered');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('clarification.answer_failed', 'customer', error);
    await redirectWithMessage(path, 'error', 'flash.clarificationFailed');
  }
}
