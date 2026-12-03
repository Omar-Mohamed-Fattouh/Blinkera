'use server';

import { unstable_rethrow } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { postCustomerNegotiationMessage } from '@blinkera/database/negotiations';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { logServerError } from './logger';
import { postCustomerNegotiationViaMarketplaceApi } from './marketplace-api';
import { readActiveOrganization } from './organization-session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

export async function postCustomerNegotiationAction(formData: FormData) {
  const threadId = formString(formData, 'threadId');
  const body = formString(formData, 'body');
  const path = `/negotiations/${threadId}`;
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

  try {
    const nest = await postCustomerNegotiationViaMarketplaceApi({ threadId, body });
    if (nest.status === 'posted') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationPosted');
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage('/negotiations', 'error', 'flash.negotiationForbidden');
    }
    if (nest.status === 'not_found') {
      await redirectWithMessage('/negotiations', 'error', 'flash.negotiationNotFound');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }

    const result = await postCustomerNegotiationMessage(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      threadId,
      body
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/negotiations', 'error', 'flash.negotiationForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/negotiations', 'error', 'flash.negotiationNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.negotiationInvalid');
    }
    if (result.status === 'posted') {
      await redirectWithMessage(path, 'notice', 'flash.negotiationPosted');
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('negotiation.customer_post_failed', 'customer', error);
    await redirectWithMessage(path, 'error', 'flash.negotiationFailed');
  }
}
