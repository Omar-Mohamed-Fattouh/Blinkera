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
    await redirectWithMessage(path, 'error', 'Select a verified account and an active organization before continuing.');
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
      await redirectWithMessage('/projects', 'error', 'You do not have permission to create a project in the active organization.');
      throw new Error('Project create forbidden.');
    }
    if (result.status !== 'created') {
      await redirectWithMessage('/projects/new', 'error', 'The project could not be saved.');
      throw new Error('Project create failed.');
    }
    await redirectLocalized(`/projects/${result.project.id}?notice=${encodeURIComponent('Project saved as a private draft.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.create_failed', 'projects', error);
    await redirectWithMessage('/projects/new', 'error', 'The project could not be saved.');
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
    await redirectWithMessage('/projects', 'error', 'Choose a valid project status.');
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
      await redirectWithMessage('/projects', 'error', 'You do not have permission to update this project.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/projects', 'error', 'That project is not in the active organization.');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'That status change is not available.');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Project status updated.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.transition_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'The project status could not be updated.');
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
      await redirectWithMessage('/projects', 'error', 'You do not have permission to submit this project.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/projects', 'error', 'That project is not in the active organization.');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'Only a draft project can be submitted for analysis.');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Project submitted. Deterministic development analysis is ready for review. This is not a live AI model.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.submit_analysis_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'The project could not be submitted for analysis.');
  }
}

export async function decideAnalysisItemAction(formData: FormData) {
  const projectId = formString(formData, 'projectId');
  const path = `/projects/${projectId}`;
  const access = await requireOrganization(path);
  const decisionRaw = formString(formData, 'decision');
  if (decisionRaw !== 'accepted' && decisionRaw !== 'rejected') {
    await redirectWithMessage(path, 'error', 'Choose accept or reject for that analysis item.');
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
      await redirectWithMessage('/projects', 'error', 'You do not have permission to update this analysis.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'That analysis item was not found.');
    }
    if (result.status === 'invalid' || result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'That decision is not available in the current project status.');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Analysis decision saved.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.analysis_decision_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'The analysis decision could not be saved.');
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
      await redirectWithMessage('/projects', 'error', 'You do not have permission to approve this analysis.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'No analysis is available to approve.');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage(path, 'error', 'Approve is only available while the analysis awaits review.');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Analysis approved. The project is ready for internal opportunity preparation later. It is still unpublished.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.analysis_approve_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'The analysis could not be approved.');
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
    await redirectWithMessage(path, 'error', 'Choose a request draft from the active organization.');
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
      await redirectWithMessage('/projects', 'error', 'You do not have permission to update this project.');
    }
    if (result.status === 'not_found') {
      await redirectWithMessage(path, 'error', 'The project and request draft must both belong to the active organization.');
    }
    if (result.status === 'conflict') {
      await redirectWithMessage(path, 'error', 'That request draft is already attached to another project.');
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Request draft attached. It is still unpublished.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.attach_failed', 'projects', error);
    await redirectWithMessage(path, 'error', 'The request draft could not be attached.');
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
      await redirectWithMessage('/provider', 'error', 'Only an owner or admin can edit the provider profile.');
    }
    if (result.status === 'invalid') {
      await redirectWithMessage('/provider', 'error', 'Choose categories from the supported catalog.');
    }
    await redirectLocalized('/provider?notice=' + encodeURIComponent('Provider profile saved as a draft. Listing it is a separate step.'));
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.save_failed', 'provider', error);
    await redirectWithMessage('/provider', 'error', 'The provider profile could not be saved.');
  }
}

export async function transitionProviderProfileAction(formData: FormData) {
  const access = await requireOrganization('/provider');
  const parsed = providerProfileTransitionSchema.safeParse({
    status: formString(formData, 'status')
  });
  if (!parsed.success) {
    await redirectWithMessage('/provider', 'error', 'Choose a valid directory status.');
    throw new Error('Invalid form input.');
  }

  try {
    const result = await transitionProviderProfile(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      nextStatus: parsed.data.status
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/provider', 'error', 'Only an owner or admin can change the directory status.');
    }
    if (result.status === 'missing' || result.status === 'incomplete') {
      await redirectWithMessage('/provider', 'error', 'Save a complete profile before listing it.');
    }
    if (result.status === 'invalid_transition') {
      await redirectWithMessage('/provider', 'error', 'That directory change is not available.');
    }
    const notice = parsed.data.status === 'listed'
      ? 'Profile listed for signed-in users. This is not verification or a match.'
      : 'Profile removed from the directory. It is now a private draft.';
    await redirectLocalized(`/provider?notice=${encodeURIComponent(notice)}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.transition_failed', 'provider', error);
    await redirectWithMessage('/provider', 'error', 'The directory status could not be updated.');
  }
}
