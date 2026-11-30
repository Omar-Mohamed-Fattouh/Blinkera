'use server';

import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import {
  projectDraftAttachmentSchema,
  projectInputSchema,
  projectTransitionSchema,
  providerProfileInputSchema,
  providerProfileTransitionSchema
} from '@blinkera/contracts/projects';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  approveProjectAnalysis,
  decideProjectAnalysisItem,
  submitProjectForAnalysis
} from '@blinkera/database/analysis';
import { attachDraftToProject, createProject, transitionProject } from '@blinkera/database/projects';
import { saveProviderProfile, transitionProviderProfile } from '@blinkera/database/providers';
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

export async function createProjectAction(formData: FormData) {
  const access = await requireOrganization('/projects/new');
  const parsed = projectInputSchema.safeParse({
    name: formString(formData, 'name'),
    objective: formString(formData, 'objective'),
    budget: formString(formData, 'budget'),
    deadline: formString(formData, 'deadline')
  });
  if (!parsed.success) {
    await redirectWithMessage('/projects/new', 'error', parsed.error.issues[0]?.message ?? 'Check the project details and try again.');
    throw new Error('Invalid form input.');
  }

  try {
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
    await redirectLocalized(`/projects/${result.project.id}?notice=${encodeURIComponent('Project saved as a private draft.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.create_failed', 'projects', error);
    await redirectWithMessage('/projects/new', 'error', 'flash.projectSaveFailed');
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
    const result = await submitProjectForAnalysis(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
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
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Project submitted. Deterministic development analysis is ready for review. This is not a live AI model.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.submit_analysis_failed', 'projects', error);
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
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'flash.analysisApproveInvalid');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Analysis approved. The project is ready for internal opportunity preparation later. It is still unpublished.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.analysis_approve_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'flash.analysisApproveFailed');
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
  const parsed = providerProfileInputSchema.safeParse({
    summary: formString(formData, 'summary'),
    serviceArea: formString(formData, 'serviceArea'),
    categorySlugs: formData.getAll('categorySlugs').filter((value): value is string => typeof value === 'string'),
    capabilities
  });
  if (!parsed.success) {
    await redirectWithMessage('/provider', 'error', parsed.error.issues[0]?.message ?? 'Check the provider profile and try again.');
    throw new Error('Invalid form input.');
  }

  try {
    const result = await saveProviderProfile(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      ...parsed.data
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
    const notice = parsed.data.status === 'listed'
      ? 'Profile listed for signed-in users. This is not verification or a match.'
      : 'Profile removed from the directory. It is now a private draft.';
    await redirectLocalized(`/provider?notice=${encodeURIComponent(notice)}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.transition_failed', 'provider', error);
    await redirectWithMessage('/provider', 'error', 'flash.providerStatusFailed');
  }
}
