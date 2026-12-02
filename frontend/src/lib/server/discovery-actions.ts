'use server';

import { unstable_rethrow } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  advanceDiscoverySession,
  createDiscoverySession,
  generateAndStoreBlueprint
} from '@blinkera/database/ai-discovery';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

async function requireUser() {
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
  }
  if (access.status !== 'ready') {
    await redirectLocalized('/account?error=' + encodeURIComponent('Verify your email to continue discovery.'));
  }
  if (access.status !== 'ready') {
    throw new Error('Expected verified account.');
  }
  return access;
}

export async function startDiscoveryAction(formData: FormData) {
  const access = await requireUser();
  const idea = formString(formData, 'ideaText').trim();
  const locale = formString(formData, 'locale').trim() || 'en';
  if (idea.length < 8) {
    await redirectLocalized('/discover?error=' + encodeURIComponent('Describe your idea in a bit more detail.'));
    return;
  }
  try {
    const created = await createDiscoverySession(database(), {
      userId: access.userId,
      organizationId: null,
      locale,
      ideaText: idea
    });
    await redirectLocalized(`/discover/${created.session.id}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.start_failed', 'customer', error);
    await redirectLocalized('/discover?error=' + encodeURIComponent('Could not start discovery.'));
  }
}

export async function answerDiscoveryAction(formData: FormData) {
  const access = await requireUser();
  const sessionId = formString(formData, 'sessionId');
  const skipped = formString(formData, 'skipped') === '1';
  try {
    const result = await advanceDiscoverySession(database(), {
      sessionId,
      userId: access.userId,
      latestAnswer: {
        questionId: formString(formData, 'questionId'),
        question: formString(formData, 'question'),
        dimension: formString(formData, 'dimension'),
        answer: skipped ? 'skipped' : formString(formData, 'answer'),
        skipped
      }
    });
    if (result.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
      return;
    }
    await redirectLocalized(`/discover/${sessionId}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.answer_failed', 'customer', error);
    await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not save answer.'));
  }
}

export async function generateBlueprintAction(formData: FormData) {
  const access = await requireUser();
  const sessionId = formString(formData, 'sessionId');
  try {
    const result = await generateAndStoreBlueprint(database(), {
      sessionId,
      userId: access.userId
    });
    if (result.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
      return;
    }
    await redirectLocalized(`/discover/${sessionId}/blueprint`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.blueprint_failed', 'customer', error);
    await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not generate blueprint.'));
  }
}
