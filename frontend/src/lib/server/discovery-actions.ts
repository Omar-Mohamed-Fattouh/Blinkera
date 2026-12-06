'use server';

import { unstable_rethrow } from 'next/navigation';
import { runAiWorkflow } from '@blinkera/ai/orchestrator';
import type { AiUsageRecord } from '@blinkera/ai/usage';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import type { AiUsageRecordInput } from '@blinkera/database/analysis';
import {
  advanceDiscoverySession,
  approveBuyerBlueprint,
  createDiscoverySession,
  generateAndStoreBlueprint,
  getDiscoverySessionForUser,
  reviseBuyerBlueprintOverview,
  reviseBuyerBlueprintRequirements
} from '@blinkera/database/ai-discovery';
import {
  blueprintRequirementDecisions,
  blueprintRequirementPriorities,
  type BlueprintOverviewEditInput,
  type BlueprintRequirementDecisionInput
} from '@blinkera/domain/business-blueprint';
import { writeDiscoveryHandoff } from '@/lib/server/discovery-handoff';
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

function toUsageInputs(entries: AiUsageRecord[]): AiUsageRecordInput[] {
  return entries.map((entry) => ({
    provider: entry.provider,
    model: entry.model,
    promptVersion: entry.promptVersion,
    requestType: entry.requestType,
    inputTokens: entry.inputTokens,
    outputTokens: entry.outputTokens,
    estimatedCostUsd: entry.estimatedCostUsd,
    durationMs: entry.durationMs,
    success: entry.success,
    errorCode: entry.errorCode,
    organizationId: entry.organizationId,
    projectId: entry.projectId,
    createdAt: entry.createdAt
  }));
}

function createCollectingUsageRecorder() {
  const entries: AiUsageRecord[] = [];
  return {
    entries,
    async record(entry: AiUsageRecord) {
      entries.push(entry);
    }
  };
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
    const usage = createCollectingUsageRecorder();
    const turn = await runAiWorkflow('business_discovery_turn', {
      idea,
      answers: []
    }, {
      organizationId: null,
      usage
    });
    const created = await createDiscoverySession(database(), {
      userId: access.userId,
      organizationId: null,
      locale,
      ideaText: idea,
      turn: {
        adapter: turn.adapter,
        promptVersion: turn.promptVersion,
        completeness: turn.completeness,
        answers: turn.answers
      },
      usageRecords: toUsageInputs(usage.entries)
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
    const loaded = await getDiscoverySessionForUser(database(), {
      sessionId,
      userId: access.userId
    });
    if (loaded.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
      return;
    }

    const usage = createCollectingUsageRecorder();
    const turn = await runAiWorkflow('business_discovery_turn', {
      idea: loaded.session.ideaText,
      answers: loaded.answers,
      latestAnswer: {
        questionId: formString(formData, 'questionId'),
        question: formString(formData, 'question'),
        dimension: formString(formData, 'dimension'),
        answer: skipped ? 'skipped' : formString(formData, 'answer'),
        skipped
      }
    }, {
      organizationId: loaded.session.organizationId,
      usage
    });

    const result = await advanceDiscoverySession(database(), {
      sessionId,
      userId: access.userId,
      turn: {
        adapter: turn.adapter,
        promptVersion: turn.promptVersion,
        completeness: turn.completeness,
        answers: turn.answers
      },
      usageRecords: toUsageInputs(usage.entries)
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
    const loaded = await getDiscoverySessionForUser(database(), {
      sessionId,
      userId: access.userId
    });
    if (loaded.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
      return;
    }

    const usage = createCollectingUsageRecorder();
    const generated = await runAiWorkflow('business_blueprint_generate', {
      idea: loaded.session.ideaText,
      answers: loaded.answers
    }, {
      organizationId: loaded.session.organizationId,
      usage
    });

    const result = await generateAndStoreBlueprint(database(), {
      sessionId,
      userId: access.userId,
      generated: {
        adapter: generated.adapter,
        promptVersion: generated.promptVersion,
        fallbackReason: generated.fallbackReason,
        blueprint: generated.blueprint
      },
      usageRecords: toUsageInputs(usage.entries)
    });
    if (result.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
      return;
    }
    await writeDiscoveryHandoff(sessionId);
    await redirectLocalized(`/discover/${sessionId}/blueprint`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.blueprint_failed', 'customer', error);
    await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not generate blueprint.'));
  }
}

function parseRequirementDecisions(formData: FormData): BlueprintRequirementDecisionInput[] {
  const ids = formData.getAll('needId').map((value) => String(value));
  const decisions: BlueprintRequirementDecisionInput[] = [];
  for (const id of ids) {
    const decisionRaw = formString(formData, `decision_${id}`);
    const priorityRaw = formString(formData, `priority_${id}`);
    const decision = blueprintRequirementDecisions.find((row) => row === decisionRaw);
    if (!decision) {
      continue;
    }
    const priority = blueprintRequirementPriorities.find((row) => row === priorityRaw);
    decisions.push({
      id,
      decision,
      ...(priority ? { priority } : {})
    });
  }
  return decisions;
}

export async function reviseBlueprintOverviewAction(formData: FormData) {
  const access = await requireUser();
  const sessionId = formString(formData, 'sessionId');
  const edits: BlueprintOverviewEditInput = {
    objective: formString(formData, 'objective') || undefined,
    businessModel: formString(formData, 'businessModel') || undefined,
    targetMarket: formString(formData, 'targetMarket') || undefined,
    intendedOutcome: formString(formData, 'intendedOutcome') || undefined,
    budget: formString(formData, 'budget') || undefined,
    location: formString(formData, 'location') || undefined,
    experience: formString(formData, 'experience') || undefined,
    constraints: formString(formData, 'constraints') || undefined,
    offerWhat: formString(formData, 'offerWhat') || undefined,
    offerQuantity: formString(formData, 'offerQuantity') || undefined,
    offerQuality: formString(formData, 'offerQuality') || undefined,
    makeOrBuy: formString(formData, 'makeOrBuy') || undefined
  };
  try {
    const result = await reviseBuyerBlueprintOverview(database(), {
      sessionId,
      userId: access.userId,
      edits
    });
    if (result.status === 'not_found' || result.status === 'invalid') {
      await redirectLocalized(
        `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Blueprint could not be revised.')
      );
      return;
    }
    if (result.status === 'already_approved') {
      await redirectLocalized(
        `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Blueprint already approved.')
      );
      return;
    }
    await redirectLocalized(
      `/discover/${sessionId}/blueprint?notice=` + encodeURIComponent('Overview updates saved as a new blueprint version.')
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.blueprint_overview_revise_failed', 'customer', error);
    await redirectLocalized(
      `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Could not save overview edits.')
    );
  }
}

export async function reviseBlueprintRequirementsAction(formData: FormData) {
  const access = await requireUser();
  const sessionId = formString(formData, 'sessionId');
  const decisions = parseRequirementDecisions(formData);
  if (decisions.length === 0) {
    await redirectLocalized(
      `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('No requirement decisions submitted.')
    );
    return;
  }
  try {
    const result = await reviseBuyerBlueprintRequirements(database(), {
      sessionId,
      userId: access.userId,
      decisions
    });
    if (result.status === 'not_found' || result.status === 'invalid') {
      await redirectLocalized(
        `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Blueprint could not be revised.')
      );
      return;
    }
    if (result.status === 'already_approved') {
      await redirectLocalized(
        `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Blueprint already approved.')
      );
      return;
    }
    await redirectLocalized(
      `/discover/${sessionId}/blueprint?notice=` + encodeURIComponent('Requirement decisions saved as a new blueprint version.')
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.blueprint_revise_failed', 'customer', error);
    await redirectLocalized(
      `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Could not save requirement decisions.')
    );
  }
}

export async function approveBlueprintAction(formData: FormData) {
  const access = await requireUser();
  const sessionId = formString(formData, 'sessionId');
  try {
    // Persist any inline decisions first when present.
    const decisions = parseRequirementDecisions(formData);
    if (decisions.length > 0) {
      const revised = await reviseBuyerBlueprintRequirements(database(), {
        sessionId,
        userId: access.userId,
        decisions
      });
      if (revised.status === 'not_found' || revised.status === 'invalid') {
        await redirectLocalized(
          `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Blueprint could not be revised before approval.')
        );
        return;
      }
    }

    const result = await approveBuyerBlueprint(database(), {
      sessionId,
      userId: access.userId
    });
    if (result.status === 'not_found' || result.status === 'invalid') {
      await redirectLocalized(
        `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Blueprint could not be approved.')
      );
      return;
    }
    if (result.status === 'pending_required') {
      await redirectLocalized(
        `/discover/${sessionId}/blueprint?error=` + encodeURIComponent(
          `Accept or reject required suggestions first (${result.pendingRequiredIds.join(', ')}).`
        )
      );
      return;
    }
    if (result.status === 'already_approved') {
      await writeDiscoveryHandoff(sessionId);
      await redirectLocalized(
        `/discover/${sessionId}/blueprint?notice=` + encodeURIComponent('Blueprint already approved.')
      );
      return;
    }
    await writeDiscoveryHandoff(sessionId);
    await redirectLocalized(
      `/discover/${sessionId}/blueprint?notice=` + encodeURIComponent('Blueprint approved. You can continue to a project brief.')
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.blueprint_approve_failed', 'customer', error);
    await redirectLocalized(
      `/discover/${sessionId}/blueprint?error=` + encodeURIComponent('Could not approve blueprint.')
    );
  }
}
