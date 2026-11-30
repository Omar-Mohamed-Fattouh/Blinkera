export const organizationRoles = ['owner', 'admin', 'member'] as const;

export type OrganizationRole = (typeof organizationRoles)[number];

export const organizationPermissions = [
  'organization:read',
  'organization:update',
  'organization:delete',
  'member:invite',
  'member:remove',
  'request:create',
  'request:read',
  'project:create',
  'project:read',
  'project:update',
  'provider:read',
  'provider:manage',
  'opportunity:respond',
  'negotiation:read',
  'negotiation:post',
  'agreement:read',
  'agreement:manage'
] as const;

export type OrganizationPermission = (typeof organizationPermissions)[number];

export const platformPermissions = [
  'project:review',
  'opportunity:read',
  'opportunity:prepare',
  'opportunity:publish',
  'proposal:evaluate',
  'proposal:shortlist',
  'negotiation:moderate',
  'agreement:record',
  'commerce:manage',
  'commerce:read'
] as const;

export type PlatformPermission = (typeof platformPermissions)[number];

const roleGrants: Record<OrganizationRole, readonly OrganizationPermission[]> = {
  owner: organizationPermissions,
  admin: [
    'organization:read',
    'organization:update',
    'member:invite',
    'member:remove',
    'request:create',
    'request:read',
    'project:create',
    'project:read',
    'project:update',
    'provider:read',
    'provider:manage',
    'opportunity:respond',
    'negotiation:read',
    'negotiation:post',
    'agreement:read',
    'agreement:manage'
  ],
  member: [
    'organization:read',
    'request:create',
    'request:read',
    'project:create',
    'project:read',
    'project:update',
    'provider:read',
    'opportunity:respond',
    'negotiation:read',
    'negotiation:post',
    'agreement:read'
  ]
};

const platformRoleGrants: Record<OrganizationRole, readonly PlatformPermission[]> = {
  owner: platformPermissions,
  admin: platformPermissions,
  member: ['project:review', 'opportunity:read', 'proposal:evaluate', 'negotiation:moderate', 'commerce:read']
};

export function isOrganizationRole(value: string): value is OrganizationRole {
  return organizationRoles.some((role) => role === value);
}

export function parseOrganizationRoles(roleList: string): OrganizationRole[] {
  const roles: OrganizationRole[] = [];

  for (const role of roleList.split(',')) {
    const normalized = role.trim();
    if (isOrganizationRole(normalized) && !roles.includes(normalized)) {
      roles.push(normalized);
    }
  }

  return roles;
}

export function permissionsForRoles(roleList: string): ReadonlySet<OrganizationPermission> {
  const granted = new Set<OrganizationPermission>();

  for (const role of parseOrganizationRoles(roleList)) {
    for (const permission of roleGrants[role]) {
      granted.add(permission);
    }
  }

  return granted;
}

export function roleAllows(roleList: string, permission: OrganizationPermission): boolean {
  return permissionsForRoles(roleList).has(permission);
}

export function platformPermissionsForRoles(roleList: string): ReadonlySet<PlatformPermission> {
  const granted = new Set<PlatformPermission>();

  for (const role of parseOrganizationRoles(roleList)) {
    for (const permission of platformRoleGrants[role]) {
      granted.add(permission);
    }
  }

  return granted;
}

export function platformRoleAllows(roleList: string, permission: PlatformPermission): boolean {
  return platformPermissionsForRoles(roleList).has(permission);
}
