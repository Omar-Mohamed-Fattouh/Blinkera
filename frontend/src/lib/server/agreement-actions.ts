'use server';

import { unstable_rethrow } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { submitProviderReviewForAgreement } from '@blinkera/database/provider-reviews';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function submitProviderReviewAction(formData: FormData) {
  const path = '/agreements';
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    return;
  }
  if (access.status !== 'ready') {
    await redirectLocalized(`${path}?error=${encodeURIComponent('Organization required.')}`);
    return;
  }

  const rating = Number(formString(formData, 'rating'));
  const optionalDim = (name: string) => {
    const raw = formString(formData, name);
    return raw ? Number(raw) : undefined;
  };
  try {
    const result = await submitProviderReviewForAgreement(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      {
        userId: access.userId,
        organizationId: access.organizationId,
        agreementId: formString(formData, 'agreementId'),
        rating,
        body: formString(formData, 'body'),
        qualityRating: optionalDim('qualityRating'),
        communicationRating: optionalDim('communicationRating'),
        timelinessRating: optionalDim('timelinessRating'),
        professionalismRating: optionalDim('professionalismRating'),
        valueRating: optionalDim('valueRating')
      }
    );
    if (result.status === 'forbidden') {
      await redirectLocalized(`${path}?error=${encodeURIComponent('Forbidden.')}`);
      return;
    }
    if (result.status === 'not_found') {
      await redirectLocalized(`${path}?error=${encodeURIComponent('Agreement not found.')}`);
      return;
    }
    if (result.status === 'not_eligible') {
      await redirectLocalized(`${path}?error=${encodeURIComponent('Reviews require a recorded agreement.')}`);
      return;
    }
    if (result.status === 'conflict') {
      await redirectLocalized(`${path}?error=${encodeURIComponent('A review already exists for this agreement.')}`);
      return;
    }
    if (result.status === 'invalid') {
      await redirectLocalized(`${path}?error=${encodeURIComponent('Rating must be an integer from 1 to 5.')}`);
      return;
    }
    await redirectLocalized(`${path}?notice=${encodeURIComponent('Review published for this recorded agreement.')}`);
  } catch (error) {
    unstable_rethrow(error);
    logServerError('agreements.review_submit_failed', 'customer', error);
    await redirectLocalized(`${path}?error=${encodeURIComponent('Review submit failed.')}`);
  }
}
