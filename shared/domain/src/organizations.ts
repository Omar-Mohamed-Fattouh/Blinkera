export const organizationKinds = ['customer', 'provider', 'platform'] as const;

export type OrganizationKind = (typeof organizationKinds)[number];

export function isOrganizationKind(value: string): value is OrganizationKind {
  return organizationKinds.some((kind) => kind === value);
}
