'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { buildWelcomeDiscoveryMessage } from '@blinkera/ai/conversational-discovery';
import { runAiWorkflow } from '@blinkera/ai/orchestrator';
import type { AiUsageRecord } from '@blinkera/ai/usage';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import type { AiUsageRecordInput } from '@blinkera/database/analysis';
import {
  advanceDiscoverySession,
  approveBuyerBlueprint,
  createConversationalDiscoverySession,
  deleteDiscoverySessionForUser,
  generateAndStoreBlueprint,
  getConversationalDiscoverySession,
  getDiscoverySessionForUser,
  linkDiscoverySessionToProject,
  reviseBuyerBlueprintOverview,
  reviseBuyerBlueprintRequirements
} from '@blinkera/database/ai-discovery';
import { createProjectFromBlueprintSession } from '@blinkera/database/blueprint-project';
import {
  blueprintRequirementDecisions,
  blueprintRequirementPriorities,
  blueprintToProjectBriefDefaults,
  type BlueprintOverviewEditInput,
  type BlueprintRequirementDecisionInput
} from '@blinkera/domain/business-blueprint';
import {
  createEmptyLiveBusinessBrief,
  liveBriefToBusinessBlueprint
} from '@blinkera/domain/conversational-discovery';
import { writeDiscoveryHandoff } from '@/lib/server/discovery-handoff';
import { createCustomerWorkspaceInline } from '@/lib/server/inline-workspace';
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
  const locale = formString(formData, 'locale').trim() === 'ar' ? 'ar' : 'en';
  const activeOrg = await readActiveOrganization();
  const organizationId = activeOrg.status === 'ready' ? activeOrg.organizationId : null;

  try {
    const welcomeContent = buildWelcomeDiscoveryMessage(locale);
    const emptyBrief = createEmptyLiveBusinessBrief(idea.slice(0, 120));

    if (idea.length === 0) {
      const created = await createConversationalDiscoverySession(database(), {
        userId: access.userId,
        organizationId,
        locale,
        ideaText: '',
        initialBrief: emptyBrief,
        initialMessages: [
          {
            role: 'assistant',
            content: welcomeContent,
            metadata: { kind: 'welcome' },
            adapter: 'deterministic_dev',
            promptVersion: 'business-discovery.chat.v2'
          }
        ],
        adapter: 'deterministic_dev',
        promptVersion: 'business-discovery.chat.v2'
      });
      await redirectLocalized(`/discover/${created.session.id}`);
      return;
    }

    const usage = createCollectingUsageRecorder();
    const turn = await runAiWorkflow('business_discovery_chat', {
      locale,
      currentBrief: emptyBrief,
      messages: [{ role: 'assistant', content: welcomeContent }],
      latestUserMessage: idea
    }, {
      organizationId,
      usage
    });

    const created = await createConversationalDiscoverySession(database(), {
      userId: access.userId,
      organizationId,
      locale,
      ideaText: idea,
      initialBrief: turn.brief,
      initialMessages: [
        {
          role: 'assistant',
          content: welcomeContent,
          metadata: { kind: 'welcome' },
          adapter: 'deterministic_dev',
          promptVersion: turn.promptVersion
        },
        {
          role: 'user',
          content: idea
        },
        {
          role: 'assistant',
          content: turn.reply,
          metadata: {
            followUpChips: turn.followUpChips,
            questionContext: turn.questionContext,
            changedFields: turn.changedFields,
            recommendedAction: turn.recommendedAction,
            fallbackReason: turn.fallbackReason,
            aiError: turn.aiError
          },
          adapter: turn.adapter,
          promptVersion: turn.promptVersion
        }
      ],
      adapter: turn.adapter,
      promptVersion: turn.promptVersion,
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
    const conversational = await getConversationalDiscoverySession(database(), {
      sessionId,
      userId: access.userId
    });
    if (conversational.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
      return;
    }

    if (conversational.session.briefJson) {
      const blueprint = liveBriefToBusinessBlueprint(conversational.brief);
      const result = await generateAndStoreBlueprint(database(), {
        sessionId,
        userId: access.userId,
        generated: {
          adapter: conversational.session.adapter === 'openai' || conversational.session.adapter === 'gemini'
            ? conversational.session.adapter
            : 'deterministic_dev',
          promptVersion: 'business-discovery.chat.v2',
          fallbackReason: null,
          blueprint
        }
      });
      if (result.status !== 'ok') {
        await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
        return;
      }
      await writeDiscoveryHandoff(sessionId);
      await redirectLocalized(`/discover/${sessionId}/blueprint`);
      return;
    }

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

/**
 * Transitions a ready conversational discovery brief directly into a Blinkera Project
 * with all extracted multi-vendor requirements materialized, then lands the buyer
 * in the Project workspace (Review -> Pay Blinkera service fee -> Submit to Ops).
 */
export async function confirmBriefAndCreateProjectAction(formData: FormData) {
  const access = await requireUser();
  const sessionId = formString(formData, 'sessionId');
  const companyName = formString(formData, 'companyName').trim();

  try {
    const db = database();
    const loaded = await getConversationalDiscoverySession(db, {
      sessionId,
      userId: access.userId
    });
    if (loaded.status !== 'ok') {
      await redirectLocalized('/discover?error=' + encodeURIComponent('Discovery session not found.'));
      return;
    }

    // If a project was already created from this session, open it directly.
    if (loaded.session.projectId) {
      await redirectLocalized(`/projects/${loaded.session.projectId}`);
      return;
    }

    if (loaded.metrics.projectReadiness.mandatoryMissing.length > 0) {
      const missingLabels = loaded.metrics.projectReadiness.mandatoryMissing.map((m) => m.label).join(', ');
      await redirectLocalized(
        `/discover/${sessionId}?error=` + encodeURIComponent(`Please complete mandatory items first: ${missingLabels}.`)
      );
      return;
    }

    if (loaded.metrics.projectReadiness.unresolvedContradictions.length > 0) {
      await redirectLocalized(
        `/discover/${sessionId}?error=` + encodeURIComponent('Please confirm the conflicting requirement(s) in your Business Brief first.')
      );
      return;
    }

    // Ensure the buyer has an active customer organization (inline creation if missing).
    const activeOrg = await readActiveOrganization();
    let organizationId: string | null = activeOrg.status === 'ready' ? activeOrg.organizationId : null;
    if (!organizationId) {
      if (companyName.length < 2) {
        await redirectLocalized(
          `/discover/${sessionId}?error=` + encodeURIComponent('Enter your company or workspace name to create the project.')
        );
        return;
      }
      const createdOrg = await createCustomerWorkspaceInline(companyName);
      if (createdOrg.status !== 'ok') {
        await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent(createdOrg.reason));
        return;
      }
      organizationId = createdOrg.organizationId;
    }

    // Materialize Blueprint -> Approve -> Create Project with requirements.
    const blueprint = liveBriefToBusinessBlueprint(loaded.brief);
    // Mark all operational needs in the blueprint as accepted since the buyer is confirming the brief.
    const confirmedBlueprint = {
      ...blueprint,
      operationalNeeds: blueprint.operationalNeeds.map((need) => ({
        ...need,
        decision: 'accepted' as const
      }))
    };

    const stored = await generateAndStoreBlueprint(db, {
      sessionId,
      userId: access.userId,
      generated: {
        adapter: loaded.session.adapter === 'openai' || loaded.session.adapter === 'gemini'
          ? loaded.session.adapter
          : 'deterministic_dev',
        promptVersion: 'business-discovery.chat.v2',
        fallbackReason: null,
        blueprint: confirmedBlueprint
      }
    });
    if (stored.status !== 'ok') {
      await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not store business blueprint.'));
      return;
    }

    const approved = await approveBuyerBlueprint(db, {
      sessionId,
      userId: access.userId
    });
    if (approved.status !== 'ok' && approved.status !== 'already_approved') {
      await redirectLocalized(`/discover/${sessionId}/blueprint?notice=` + encodeURIComponent('Review and approve your blueprint requirements to continue.'));
      return;
    }

    const defaults = blueprintToProjectBriefDefaults(confirmedBlueprint);
    const projectName = (loaded.brief.title || defaults.name || 'Business Project').trim().slice(0, 120);
    const objective = [
      loaded.brief.overview.objective.value,
      loaded.brief.productOrService.description.value
        ? `Product / service: ${loaded.brief.productOrService.description.value}`
        : null,
      loaded.brief.overview.location.value ? `Location: ${loaded.brief.overview.location.value}` : null,
      loaded.brief.executionRequirements.requiredServices.value
        ? `Required services: ${loaded.brief.executionRequirements.requiredServices.value}`
        : null,
      loaded.brief.productOrService.technicalSpecs.value
        ? `Technical specs: ${loaded.brief.productOrService.technicalSpecs.value}`
        : null,
      loaded.brief.additionalInfo.constraints.value
        ? `Constraints: ${loaded.brief.additionalInfo.constraints.value}`
        : null
    ].filter(Boolean).join('\n\n').slice(0, 4000);

    const createdProject = await createProjectFromBlueprintSession(db, {
      userId: access.userId,
      organizationId,
      sessionId,
      name: projectName.length >= 2 ? projectName : 'Business Project',
      objective: objective.length >= 12 ? objective : `${projectName} — structured business discovery project.`,
      budget: (loaded.brief.budgetAndResources.estimatedBudget.value || defaults.budget || 'Not specified').slice(0, 1000),
      deadline: (loaded.brief.timeline.expectedLaunchDate.value || defaults.deadline || 'Flexible').slice(0, 1000)
    });

    if (createdProject.status !== 'created') {
      await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not create project from discovery brief.'));
      return;
    }

    await linkDiscoverySessionToProject(db, {
      sessionId,
      userId: access.userId,
      projectId: createdProject.project.id
    });

    await redirectLocalized(
      `/projects/${createdProject.project.id}?notice=` +
        encodeURIComponent(`Project created from your Business Brief with ${createdProject.requirementCount} structured requirements.`)
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('discovery.confirm_create_project_failed', 'customer', error);
    await redirectLocalized(`/discover/${sessionId}?error=` + encodeURIComponent('Could not create project from brief.'));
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

export async function deleteDiscoverySessionAction(
  sessionId: string
): Promise<{ ok: boolean; error?: string }> {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return { ok: false, error: 'Unauthorized.' };
  }
  const cleanId = sessionId.trim();
  if (!cleanId) {
    return { ok: false, error: 'Missing session ID.' };
  }
  try {
    const result = await deleteDiscoverySessionForUser(database(), {
      sessionId: cleanId,
      userId: access.userId
    });
    if (result.status === 'not_found') {
      return { ok: false, error: 'Session not found.' };
    }
    if (result.status === 'linked_to_project') {
      return { ok: false, error: 'Sessions already converted into a project cannot be deleted.' };
    }
    revalidatePath('/[locale]/discover', 'page');
    return { ok: true };
  } catch (error) {
    logServerError('discovery.delete_session_failed', 'customer', error);
    return { ok: false, error: 'Could not delete discovery session.' };
  }
}
