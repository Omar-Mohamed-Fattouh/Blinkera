import { canWithdrawProposal, isProposalStatus } from './proposals';

export const providerProfileStatuses = ['draft', 'listed'] as const;

export type ProviderProfileStatus = (typeof providerProfileStatuses)[number];

const providerProfileTransitions: Record<ProviderProfileStatus, readonly ProviderProfileStatus[]> = {
  draft: ['listed'],
  listed: ['draft']
};

export function isProviderProfileStatus(value: string): value is ProviderProfileStatus {
  return providerProfileStatuses.some((status) => status === value);
}

export function nextProviderProfileStatuses(status: ProviderProfileStatus): readonly ProviderProfileStatus[] {
  return providerProfileTransitions[status];
}

export function canTransitionProviderProfile(from: ProviderProfileStatus, to: ProviderProfileStatus): boolean {
  return providerProfileTransitions[from].includes(to);
}

/** Delisting is listed → draft (directory inactive). */
export function isProviderDelisting(from: ProviderProfileStatus, to: ProviderProfileStatus): boolean {
  return from === 'listed' && to === 'draft';
}

/**
 * Open marketplace proposals that must be withdrawn when a provider leaves the directory (MDB-024).
 * Accepted / rejected / expired / already withdrawn proposals are left untouched.
 */
export function shouldWithdrawProposalOnProviderDelist(status: string): boolean {
  if (!isProposalStatus(status)) {
    return false;
  }
  return canWithdrawProposal(status);
}

export function countProposalsWithdrawnOnProviderDelist(
  statuses: ReadonlyArray<string>
): number {
  return statuses.filter(shouldWithdrawProposalOnProviderDelist).length;
}

/**
 * Directory delist never cancels accepted awards or open commerce — those stay for ops / finance.
 */
export function providerDelistPreservesAcceptedWork(
  proposalStatusesList: ReadonlyArray<string>
): boolean {
  return proposalStatusesList.some((status) => status === 'accepted');
}

export type ProviderDelistEffects = {
  removesDirectoryListing: true;
  withdrawsOpenProposals: boolean;
  withdrawnProposalCount: number;
  preservesAcceptedWork: boolean;
};

export function summarizeProviderDelistEffects(
  proposalStatusesList: ReadonlyArray<string>
): ProviderDelistEffects {
  const withdrawnProposalCount = countProposalsWithdrawnOnProviderDelist(proposalStatusesList);
  return {
    removesDirectoryListing: true,
    withdrawsOpenProposals: withdrawnProposalCount > 0,
    withdrawnProposalCount,
    preservesAcceptedWork: providerDelistPreservesAcceptedWork(proposalStatusesList)
  };
}
