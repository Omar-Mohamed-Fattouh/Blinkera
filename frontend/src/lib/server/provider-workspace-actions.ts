'use server';

import { unstable_rethrow } from 'next/navigation';
import {
  isProviderOnboardingStep,
  nextOnboardingStep,
  sanitizeProviderTypeAttributes
} from '@blinkera/domain/provider-types';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { submitProviderVerificationDocument } from '@blinkera/database/provider-documents';
import {
  createProviderPortfolioItem,
  deleteProviderPortfolioItem
} from '@blinkera/database/provider-portfolio';
import { saveProviderOnboardingStep } from '@blinkera/database/providers';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

async function requireProviderOrg(path: string) {
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
  }
  if (access.status !== 'ready') {
    await redirectLocalized(`${path}?error=${encodeURIComponent('Organization required.')}`);
  }
  if (access.status !== 'ready') {
    throw new Error('Expected ready workspace.');
  }
  return access;
}

export async function saveOnboardingStepAction(formData: FormData) {
  const step = formString(formData, 'step');
  const path = `/provider/onboarding?step=${encodeURIComponent(step || 'identity')}`;
  const access = await requireProviderOrg(path);
  if (!isProviderOnboardingStep(step)) {
    await redirectLocalized('/provider/onboarding?step=identity&error=Invalid%20step');
    return;
  }

  const yearRaw = formString(formData, 'yearEstablished').trim();
  const capabilities = formString(formData, 'capabilities')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const categorySlugs = formData.getAll('categorySlugs').filter((value): value is string => typeof value === 'string');

  const providerTypeSlug = formString(formData, 'providerTypeSlug') || null;
  const rawAttributes: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string' && key.startsWith('attr_')) {
      rawAttributes[key.slice(5)] = value;
    }
  }
  const attributes = sanitizeProviderTypeAttributes(providerTypeSlug, rawAttributes);

  try {
    const result = await saveProviderOnboardingStep(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      step,
      patch: {
        providerTypeSlug,
        legalName: formString(formData, 'legalName'),
        websiteUrl: formString(formData, 'websiteUrl'),
        hqCountry: formString(formData, 'hqCountry'),
        hqCity: formString(formData, 'hqCity'),
        yearEstablished: yearRaw ? Number(yearRaw) : null,
        employeeBand: formString(formData, 'employeeBand'),
        summary: formString(formData, 'summary') || undefined,
        serviceArea: formString(formData, 'serviceArea') || undefined,
        categorySlugs: categorySlugs.length > 0 || step === 'services' ? categorySlugs : undefined,
        capabilities: step === 'capabilities' || step === 'services' ? capabilities : undefined,
        attributes: Object.keys(attributes).length > 0 ? attributes : undefined
      }
    });
    if (result.status !== 'saved') {
      await redirectLocalized(`${path}&error=${encodeURIComponent('Could not save this step.')}`);
      return;
    }
    const advance = formString(formData, 'advance') === '1';
    const next = advance ? nextOnboardingStep(step) : null;
    if (next) {
      await redirectLocalized(`/provider/onboarding?step=${next}&notice=${encodeURIComponent('Saved. Continue when ready.')}`);
      return;
    }
    await redirectLocalized(`/provider/onboarding?step=${step}&notice=${encodeURIComponent('Progress saved.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.onboarding_save_failed', 'provider', error);
    await redirectLocalized(`${path}&error=${encodeURIComponent('Save failed.')}`);
  }
}

export async function createPortfolioItemAction(formData: FormData) {
  const access = await requireProviderOrg('/provider/portfolio');
  try {
    const result = await createProviderPortfolioItem(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      title: formString(formData, 'title'),
      summary: formString(formData, 'summary'),
      industry: formString(formData, 'industry'),
      categorySlug: formString(formData, 'categorySlug') || null,
      role: formString(formData, 'role'),
      externalUrl: formString(formData, 'externalUrl'),
      published: formString(formData, 'published') === '1'
    });
    if (result.status === 'forbidden') {
      await redirectLocalized('/provider/portfolio?error=Forbidden');
      return;
    }
    if (result.status !== 'created') {
      await redirectLocalized('/provider/portfolio?error=Invalid%20portfolio%20item');
      return;
    }
    await redirectLocalized('/provider/portfolio?notice=Portfolio%20item%20saved');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.portfolio_create_failed', 'provider', error);
    await redirectLocalized('/provider/portfolio?error=Save%20failed');
  }
}

export async function deletePortfolioItemAction(formData: FormData) {
  const access = await requireProviderOrg('/provider/portfolio');
  try {
    await deleteProviderPortfolioItem(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      itemId: formString(formData, 'itemId')
    });
    await redirectLocalized('/provider/portfolio?notice=Item%20removed');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.portfolio_delete_failed', 'provider', error);
    await redirectLocalized('/provider/portfolio?error=Delete%20failed');
  }
}

export async function submitVerificationDocumentAction(formData: FormData) {
  const access = await requireProviderOrg('/provider/documents');
  try {
    const result = await submitProviderVerificationDocument(database(), {
      userId: access.userId,
      organizationId: access.organizationId,
      documentKind: formString(formData, 'documentKind'),
      title: formString(formData, 'title'),
      storageRef: formString(formData, 'storageRef'),
      notes: formString(formData, 'notes')
    });
    if (result.status === 'forbidden') {
      await redirectLocalized('/provider/documents?error=Forbidden');
      return;
    }
    if (result.status !== 'submitted') {
      await redirectLocalized('/provider/documents?error=Invalid%20document');
      return;
    }
    await redirectLocalized(
      '/provider/documents?notice=' + encodeURIComponent('Document recorded as submitted — not verified until ops review.')
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.document_submit_failed', 'provider', error);
    await redirectLocalized('/provider/documents?error=Submit%20failed');
  }
}
