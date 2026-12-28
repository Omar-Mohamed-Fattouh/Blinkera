'use server';

import { unstable_rethrow } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import {
  projectDraftAttachmentSchema,
  projectInputSchema,
  projectTransitionSchema,
  providerProfileInputSchema,
  providerProfileTransitionSchema
} from '@blinkera/contracts/projects';
import { analyzeProjectRequest } from '@blinkera/ai/project-analysis';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  approveProjectAnalysis,
  decideProjectAnalysisItem,
  submitProjectForAnalysis,
  type AiUsageRecordInput,
  type ProjectAnalysisDraft
} from '@blinkera/database/analysis';
import { createProjectFromBlueprintSession } from '@blinkera/database/blueprint-project';
import { clearDiscoveryHandoff } from '@/lib/server/discovery-handoff';
import {
  attachDraftToProject,
  createProject,
  deleteProjectForBuyer,
  getProject,
  transitionProject,
  updateProjectBrief
} from '@blinkera/database/projects';
import {
  decideRequirementForBuyer,
  updateRequirementForBuyer
} from '@blinkera/database/requirements';
import { saveProviderProfile, transitionProviderProfile } from '@blinkera/database/providers';
import {
  createProjectViaMarketplaceApi,
  saveProviderProfileViaMarketplaceApi,
  transitionProviderProfileViaMarketplaceApi
} from './marketplace-api';
import { readActiveOrganization, readVerifiedAccount } from './organization-session';
import { createCustomerWorkspaceInline } from './inline-workspace';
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

/**
 * Resolves the workspace a new project should be created in.
 * Buyers without a company yet get one created inline from the company-name
 * field on the same project form, so project creation is a single submit.
 */
async function resolveProjectCreateAccess(
  formData: FormData,
  path: string
): Promise<{ userId: string; organizationId: string; createdInline: boolean }> {
  const current = await readActiveOrganization();
  if (current.status !== 'no_organization') {
    const access = await requireOrganization(path);
    return { userId: access.userId, organizationId: access.organizationId, createdInline: false };
  }

  const verified = await readVerifiedAccount();
  if (verified.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const created = await createCustomerWorkspaceInline(formString(formData, 'companyName'));
  if (created.status !== 'ok') {
    await redirectWithMessage(path, 'error', created.reason);
    throw new Error('Workspace create failed.');
  }
  return { userId: verified.userId, organizationId: created.organizationId, createdInline: true };
}

function clipField(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) {
    return trimmed;
  }
  return `${trimmed.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function composeProjectBrief(formData: FormData) {
  const idea = formString(formData, 'idea');
  const product = formString(formData, 'product');
  const quantity = formString(formData, 'quantity');
  const location = formString(formData, 'location');
  const materials = formString(formData, 'materials');
  const quality = formString(formData, 'quality');
  const extras = formString(formData, 'extras');
  const directObjective = formString(formData, 'objective');

  if (!idea && !product && directObjective) {
    return clipField(directObjective, 4000);
  }

  const sections = [
    idea ? `Business idea: ${idea}` : null,
    product ? `Product or service: ${product}` : null,
    quantity ? `Quantity / scope: ${quantity}` : null,
    location ? `Preferred location: ${location}` : null,
    materials ? `Materials / specifications: ${materials}` : null,
    quality ? `Quality / certifications: ${quality}` : null,
    extras ? `Additional requirements: ${extras}` : null
  ].filter((section): section is string => Boolean(section));

  return clipField(sections.join('\n\n'), 4000);
}

export async function createProjectAction(formData: FormData) {
  const discoverySessionId = formString(formData, 'discoverySessionId').trim();
  const parsed = projectInputSchema.safeParse({
    name: clipField(formString(formData, 'name'), 120),
    objective: composeProjectBrief(formData),
    budget: clipField(formString(formData, 'budget'), 1000),
    deadline: clipField(formString(formData, 'deadline'), 1000)
  });
  if (!parsed.success) {
    await redirectWithMessage('/projects/new', 'error', parsed.error.issues[0]?.message ?? 'Check the project details and try again.');
    throw new Error('Invalid form input.');
  }

  // Validate the project fields first so a typo never leaves a half-created company behind.
  const access = await resolveProjectCreateAccess(formData, '/projects/new');

  try {
    if (discoverySessionId) {
      const fromBlueprint = await createProjectFromBlueprintSession(database(), {
        userId: access.userId,
        organizationId: access.organizationId,
        sessionId: discoverySessionId,
        ...parsed.data
      });
      if (fromBlueprint.status === 'forbidden') {
        await redirectWithMessage('/projects', 'error', 'flash.projectCreateForbidden');
        throw new Error('Project create forbidden.');
      }
      if (fromBlueprint.status === 'blueprint_not_found') {
        await redirectWithMessage('/projects/new', 'error', 'Discovery blueprint not found for this session.');
        throw new Error('Blueprint missing.');
      }
      if (fromBlueprint.status === 'blueprint_not_approved') {
        await redirectWithMessage(
          `/discover/${discoverySessionId}/blueprint`,
          'error',
          'Approve the blueprint requirements before creating a project.'
        );
        throw new Error('Blueprint not approved.');
      }
      if (fromBlueprint.status !== 'created') {
        await redirectWithMessage('/projects/new', 'error', 'flash.projectSaveFailed');
        throw new Error('Project create failed.');
      }
      await clearDiscoveryHandoff();
      await redirectLocalized(
        `/projects/${fromBlueprint.project.id}?notice=${encodeURIComponent(
          `Draft created from blueprint with ${fromBlueprint.requirementCount} suggested requirements.`
        )}`
      );
      return;
    }

    // The Nest API reads the request cookie, which still lacks the workspace that was
    // just created inline, so that path would be rejected. Use the database path instead.
    const nest = access.createdInline
      ? ({ status: 'skipped' } as const)
      : await createProjectViaMarketplaceApi(parsed.data);
    if (nest.status === 'created') {
      await redirectWithMessage(`/projects/${nest.projectId}`, 'notice', 'flash.projectDraftSaved');
      return;
    }
    if (nest.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectCreateForbidden');
      throw new Error('Project create forbidden.');
    }
    if (nest.status === 'invalid') {
      await redirectWithMessage('/projects/new', 'error', 'flash.projectSaveFailed');
      throw new Error('Project create invalid.');
    }
    if (nest.status === 'uncertain') {
      await redirectWithMessage(
        '/projects',
        'error',
        'Could not confirm whether the project was created. Check your projects before trying again.'
      );
      throw new Error('Project create outcome uncertain.');
    }

    const result = await createProject(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      ...parsed.data
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectCreateForbidden');
      throw new Error('Project create forbidden.');
    }
    if (result.status !== 'created') {
      await redirectWithMessage('/projects/new', 'error', 'flash.projectSaveFailed');
      throw new Error('Project create failed.');
    }
    await redirectWithMessage(`/projects/${result.project.id}`, 'notice', 'flash.projectDraftSaved');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.create_failed', 'projects', error);
    await redirectWithMessage('/projects/new', 'error', 'flash.projectSaveFailed');
  }
}

export async function updateProjectAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}/edit`;
  const access = await requireOrganization(path);
  const parsed = projectInputSchema.safeParse({
    name: clipField(formString(formData, 'name'), 120),
    objective: composeProjectBrief(formData),
    budget: clipField(formString(formData, 'budget'), 1000),
    deadline: clipField(formString(formData, 'deadline'), 1000)
  });
  if (!parsed.success) {
    await redirectWithMessage(path, 'error', parsed.error.issues[0]?.message ?? 'Check the project details and try again.');
    throw new Error('Invalid form input.');
  }
  if (!z.uuid().safeParse(projectId).success) {
    await redirectWithMessage('/projects', 'error', 'flash.projectNotInOrg');
    throw new Error('Invalid project id.');
  }

  try {
    const result = await updateProjectBrief(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId,
      ...parsed.data
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectUpdateForbidden');
      throw new Error('Project update forbidden.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/projects', 'error', 'flash.projectNotInOrg');
      throw new Error('Project not found.');
    }
    if (result.status === 'conflict') {
      await redirectWithMessage(`/projects/${projectId}`, 'error', 'flash.projectEditUnavailable');
      throw new Error('Project edit unavailable.');
    }
    if (result.status !== 'updated') {
      await redirectWithMessage(path, 'error', 'flash.projectSaveFailed');
      throw new Error('Project update failed.');
    }
    await redirectLocalized(`/projects/${projectId}?notice=${encodeURIComponent('Project brief updated. Submit again for analysis when ready.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.update_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.projectSaveFailed');
  }
}

export async function transitionProjectAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}`;
  const access = await requireOrganization(path);
  const parsed = projectTransitionSchema.safeParse({
    projectId,
    status: formString(formData, 'status')
  });
  if (!parsed.success) {
    await redirectWithMessage('/projects', 'error', 'flash.projectStatusInvalid');
    throw new Error('Invalid form input.');
  }

  try {
    const result = await transitionProject(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId: parsed.data.projectId,
      nextStatus: parsed.data.status
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectUpdateForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/projects', 'error', 'flash.projectNotInOrg');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.projectStatusUnavailable');
    }
    if (result.status === 'payment_required') {
      await redirectLocalized(
        `${path}/pay?error=${encodeURIComponent('Pay the Blinkera service fee before changing this project to the requested status.')}`
      );
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Project status updated.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.transition_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.projectStatusFailed');
  }
}

export async function submitProjectAnalysisAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}`;
  const access = await requireOrganization(path);

  try {
    const loaded = await getProject(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
    });
    if (loaded.status !== 'ok') {
      await redirectWithMessage(
        loaded.status === 'forbidden' ? '/projects' : '/projects',
        'error',
        loaded.status === 'forbidden' ? 'flash.projectSubmitForbidden' : 'flash.projectNotInOrg'
      );
      return;
    }

    const usageRecords: AiUsageRecordInput[] = [];
    const localeRaw = await getLocale();
    const locale = localeRaw === 'ar' ? 'ar' as const : 'en' as const;
    const resolved = await analyzeProjectRequest({
      name: loaded.project.name,
      objective: loaded.project.objective,
      budget: loaded.project.budget,
      deadline: loaded.project.deadline,
      locale
    }, {
      organizationId: access.organizationId,
      projectId,
      usage: {
        async record(entry) {
          usageRecords.push({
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
          });
        }
      }
    });

    const analysisDraft: ProjectAnalysisDraft | null = resolved.status === 'ok'
      ? resolved.analysis
      : null;

    const result = await submitProjectForAnalysis(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId,
      analysisDraft,
      usageRecords,
      locale
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectSubmitForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/projects', 'error', 'flash.projectNotInOrg');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.projectSubmitInvalid');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Project submitted. Your analysis is ready for review.')}`);
  } catch (error) {
    unstable_rethrow(error);
    const detail =
      error instanceof Error
        ? `${error.message}${error.cause instanceof Error ? ` | cause: ${error.cause.message}` : ''}`
        : 'unknown';
    logServerError('project.submit_analysis_failed', 'projects', new Error(detail.slice(0, 1200)));
    await redirectWithMessage(path, 'error', 'flash.projectSubmitFailed');
  }
}

export async function decideAnalysisItemAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}`;
  const access = await requireOrganization(path);
  const decisionRaw = formString(formData, 'decision');
  if (decisionRaw !== 'accepted' && decisionRaw !== 'rejected') {
    await redirectWithMessage(path, 'error', 'flash.analysisDecisionInvalid');
    throw new Error('Invalid analysis decision.');
  }
  const decision = decisionRaw;

  try {
    const result = await decideProjectAnalysisItem(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId,
      itemId: formString(formData, 'itemId'),
      decision
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.analysisUpdateForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.analysisItemNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.analysisDecisionUnavailable');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Analysis decision saved.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.analysis_decision_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.analysisDecisionFailed');
  }
}

export async function approveAnalysisAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}`;
  const access = await requireOrganization(path);

  try {
    const result = await approveProjectAnalysis(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.analysisApproveForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.analysisApproveMissing');
    }
    if (result.status === 'payment_required') {
      await redirectLocalized(
        `${path}/pay?error=${encodeURIComponent('Pay the Blinkera service fee before sending this project to Operations.')}`
      );
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.analysisApproveInvalid');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Sent to Blinkera ops for preliminary review. Confirmed needs are preserved; nothing was published to providers.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.analysis_approve_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.analysisApproveFailed');
  }
}

export async function decideRequirementBuyerAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}?tab=review`;
  const access = await requireOrganization(path);
  const decisionRaw = formString(formData, 'decision');
  if (
    decisionRaw !== 'confirmed'
    && decisionRaw !== 'rejected'
    && decisionRaw !== 'postponed'
  ) {
    await redirectWithMessage(path, 'error', 'flash.analysisDecisionInvalid');
    throw new Error('Invalid requirement decision.');
  }

  try {
    const result = await decideRequirementForBuyer(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId,
      requirementId: formString(formData, 'requirementId'),
      decision: decisionRaw
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.analysisUpdateForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.analysisItemNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition' || result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.analysisDecisionUnavailable');
    }
    const notice =
      decisionRaw === 'confirmed'
        ? 'Need confirmed. Nothing was published.'
        : decisionRaw === 'rejected'
          ? 'Marked as not needed. Nothing was published.'
          : 'Saved for later. Nothing was published.';
    await redirectLocalized(`${path}&notice=${encodeURIComponent(notice)}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.requirement_buyer_decision_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.analysisDecisionFailed');
  }
}

export async function updateRequirementBuyerAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}?tab=review`;
  const access = await requireOrganization(path);

  try {
    const result = await updateRequirementForBuyer(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId,
      requirementId: formString(formData, 'requirementId'),
      title: formString(formData, 'title'),
      description: formString(formData, 'description')
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectUpdateForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.analysisItemNotFound');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition' || result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.analysisDecisionUnavailable');
    }
    await redirectLocalized(`${path}&notice=${encodeURIComponent('Need updated. Nothing was published.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.requirement_buyer_update_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.analysisDecisionFailed');
  }
}

export async function deleteProjectAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}`;
  const access = await requireOrganization(path);

  try {
    const result = await deleteProjectForBuyer(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectUpdateForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/projects', 'error', 'flash.projectNotInOrg');
    }
    if (result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.projectStatusUnavailable');
    }
    if (result.status === 'deleted') {
      await redirectLocalized(`/projects?notice=${encodeURIComponent('Project deleted.')}`);
    }
    await redirectLocalized(`/projects?notice=${encodeURIComponent('Project cancelled.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.delete_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.projectStatusFailed');
  }
}

export async function attachDraftAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}`;
  const access = await requireOrganization(path);
  const parsed = projectDraftAttachmentSchema.safeParse({
    projectId,
    draftId: formString(formData, 'draftId')
  });
  if (!parsed.success) {
    await redirectWithMessage(path, 'error', 'flash.draftChoose');
    throw new Error('Invalid form input.');
  }

  try {
    const result = await attachDraftToProject(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId: parsed.data.projectId,
      draftId: parsed.data.draftId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/projects', 'error', 'flash.projectUpdateForbidden');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'flash.draftAttachMismatch');
    }
    if (result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'flash.draftAttachConflict');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Request draft attached. It is still unpublished.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.attach_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.draftAttachFailed');
  }
}

export async function saveProviderProfileAction(formData: FormData) {
  const access = await requireOrganization('/provider');
  const capabilities = formString(formData, 'capabilities')
    .split(',')
    .map((capability) => capability.trim())
    .filter((capability) => capability.length > 0);
  const yearRaw = formString(formData, 'yearEstablished').trim();
  const parsed = providerProfileInputSchema.safeParse({
    summary: formString(formData, 'summary'),
    serviceArea: formString(formData, 'serviceArea'),
    categorySlugs: formData.getAll('categorySlugs').filter((value): value is string => typeof value === 'string'),
    capabilities,
    providerTypeSlug: formString(formData, 'providerTypeSlug'),
    legalName: formString(formData, 'legalName'),
    websiteUrl: formString(formData, 'websiteUrl'),
    hqCountry: formString(formData, 'hqCountry'),
    hqCity: formString(formData, 'hqCity'),
    yearEstablished: yearRaw ? Number(yearRaw) : null,
    employeeBand: formString(formData, 'employeeBand')
  });
  if (!parsed.success) {
    await redirectWithMessage('/provider', 'error', parsed.error.issues[0]?.message ?? 'Check the provider profile and try again.');
    throw new Error('Invalid form input.');
  }

  try {
    const viaNest = await saveProviderProfileViaMarketplaceApi({
      summary: parsed.data.summary,
      serviceArea: parsed.data.serviceArea,
      categorySlugs: parsed.data.categorySlugs,
      capabilities: parsed.data.capabilities,
      providerTypeSlug: parsed.data.providerTypeSlug || '',
      legalName: parsed.data.legalName,
      websiteUrl: parsed.data.websiteUrl,
      hqCountry: parsed.data.hqCountry,
      hqCity: parsed.data.hqCity,
      yearEstablished: parsed.data.yearEstablished ?? null,
      employeeBand: parsed.data.employeeBand || ''
    });
    if (viaNest.status === 'forbidden') {
      await redirectWithMessage('/provider', 'error', 'flash.providerEditForbidden');
    }
    if (viaNest.status === 'invalid') {
      await redirectWithMessage('/provider', 'error', 'flash.providerCategoriesInvalid');
    }
    if (viaNest.status === 'saved') {
      await redirectLocalized('/provider?notice=' + encodeURIComponent('Provider profile saved as a draft. Listing it is a separate step.'));
    }

    const result = await saveProviderProfile(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      summary: parsed.data.summary,
      serviceArea: parsed.data.serviceArea,
      categorySlugs: parsed.data.categorySlugs,
      capabilities: parsed.data.capabilities,
      providerTypeSlug: parsed.data.providerTypeSlug || null,
      legalName: parsed.data.legalName,
      websiteUrl: parsed.data.websiteUrl,
      hqCountry: parsed.data.hqCountry,
      hqCity: parsed.data.hqCity,
      yearEstablished: parsed.data.yearEstablished ?? null,
      employeeBand: parsed.data.employeeBand || '',
      onboardingStep: 'services'
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/provider', 'error', 'flash.providerEditForbidden');
    }
    if (result.status === 'invalid') {
      await redirectWithMessage('/provider', 'error', 'flash.providerCategoriesInvalid');
    }
    await redirectLocalized('/provider?notice=' + encodeURIComponent('Provider profile saved as a draft. Listing it is a separate step.'));
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.save_failed', 'provider', error);
    await redirectWithMessage('/provider', 'error', 'flash.providerSaveFailed');
  }
}

export async function transitionProviderProfileAction(formData: FormData) {
  const access = await requireOrganization('/provider');
  const parsed = providerProfileTransitionSchema.safeParse({
    status: formString(formData, 'status')
  });
  if (!parsed.success) {
    await redirectWithMessage('/provider', 'error', 'flash.providerStatusInvalid');
    throw new Error('Invalid form input.');
  }

  try {
    const viaNest = await transitionProviderProfileViaMarketplaceApi({
      status: parsed.data.status
    });
    if (viaNest.status === 'forbidden') {
      await redirectWithMessage('/provider', 'error', 'flash.providerStatusForbidden');
    }
    if (viaNest.status === 'not_found' || viaNest.status === 'incomplete') {
      await redirectWithMessage('/provider', 'error', 'flash.providerStatusIncomplete');
    }
    if (viaNest.status === 'invalid') {
      await redirectWithMessage('/provider', 'error', 'flash.providerStatusUnavailable');
    }
    if (viaNest.status === 'updated') {
      let notice: string;
      if (parsed.data.status === 'listed') {
        notice = viaNest.matchCount > 0
          ? `Profile listed. Matched to ${viaNest.matchCount} published opportunity(ies) in your categories. This is not verification.`
          : 'Profile listed for signed-in users. Matching runs for published opportunities in your categories. This is not verification.';
      } else {
        notice = viaNest.withdrawnProposalCount > 0
          ? `Profile removed from the directory. ${viaNest.withdrawnProposalCount} open proposal(s) were withdrawn. Accepted awards and commerce stay unchanged.`
          : 'Profile removed from the directory. It is now a private draft. Accepted awards and commerce stay unchanged.';
      }
      await redirectLocalized(`/provider?notice=${encodeURIComponent(notice)}`);
    }

    const result = await transitionProviderProfile(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      nextStatus: parsed.data.status
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/provider', 'error', 'flash.providerStatusForbidden');
    }
    if (result.status === 'missing' || result.status === 'incomplete') {
      await redirectWithMessage('/provider', 'error', 'flash.providerStatusIncomplete');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage('/provider', 'error', 'flash.providerStatusUnavailable');
    }
    let notice: string;
    if (parsed.data.status === 'listed') {
      notice = result.status === 'updated' && result.matchCount > 0
        ? `Profile listed. Matched to ${result.matchCount} published opportunity(ies) in your categories. This is not verification.`
        : 'Profile listed for signed-in users. Matching runs for published opportunities in your categories. This is not verification.';
    } else if (result.status === 'updated') {
      const withdrawn = result.withdrawnProposalCount ?? 0;
      notice = withdrawn > 0
        ? `Profile removed from the directory. ${withdrawn} open proposal(s) were withdrawn. Accepted awards and commerce stay unchanged.`
        : 'Profile removed from the directory. It is now a private draft. Accepted awards and commerce stay unchanged.';
    } else {
      notice = 'Profile removed from the directory. It is now a private draft.';
    }
    await redirectLocalized(`/provider?notice=${encodeURIComponent(notice)}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.transition_failed', 'provider', error);
    await redirectWithMessage('/provider', 'error', 'flash.providerStatusFailed');
  }
}
