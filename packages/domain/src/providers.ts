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
