export const organizationRoles = ['owner', 'admin', 'member', 'support', 'finance'] as const;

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
  'agreement:manage',
  'support:ticket:create',
  'support:ticket:read',
  'conversation:read',
  'conversation:post',
  'finance:self:read'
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
  'commerce:read',
  'provider:verify',
  'support:ticket:read',
  'support:ticket:act',
  'conversation:moderate',
  'chat:unlock',
  'payout:approve',
  'dispute:decide'
] as const;

export type PlatformPermission = (typeof platformPermissions)[number];

const tenantMemberPerms: OrganizationPermission[] = [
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
  'agreement:read',
  'support:ticket:create',
  'support:ticket:read',
  'conversation:read',
  'conversation:post',
  'finance:self:read'
];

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
    'agreement:manage',
    'support:ticket:create',
    'support:ticket:read',
    'conversation:read',
    'conversation:post',
    'finance:self:read'
  ],
  member: tenantMemberPerms,
  /** Platform-only seats — no tenant marketplace grants when used on customer/provider orgs. */
  support: ['organization:read', 'support:ticket:read', 'conversation:read'],
  finance: ['organization:read', 'finance:self:read', 'conversation:read']
};

/**
 * Platform staff mapping:
 * - owner/admin = Ops Admin (marketplace write)
 * - member = CEO intelligence read-only
 * - support = tickets + conversations (no commerce manage / publish / shortlist / verify)
 * - finance = commerce manage + payouts (no publish / shortlist / verify)
 */
const platformRoleGrants: Record<OrganizationRole, readonly PlatformPermission[]> = {
  owner: platformPermissions,
  admin: platformPermissions,
  member: ['project:review', 'opportunity:read', 'commerce:read'],
  support: [
    'project:review',
    'opportunity:read',
    'support:ticket:read',
    'support:ticket:act',
    'conversation:moderate'
  ],
  finance: [
    'opportunity:read',
    'commerce:manage',
    'commerce:read',
    'payout:approve',
    'support:ticket:read',
    'conversation:moderate'
  ]
};

/** Ops Admin / platform owner — can write marketplace workflows. */
export function isPlatformOpsRole(roleList: string): boolean {
  return parseOrganizationRoles(roleList).some((role) => role === 'owner' || role === 'admin');
}

/** Dashboard staff navigation tree for a platform membership role list. */
export type PlatformStaffNavMode = 'ops' | 'ceo' | 'finance' | 'support';

export function resolvePlatformStaffNavMode(roleList: string): PlatformStaffNavMode {
  if (isPlatformOpsRole(roleList)) {
    return 'ops';
  }
  if (isPlatformFinanceRole(roleList)) {
    return 'finance';
  }
  if (isPlatformSupportRole(roleList)) {
    return 'support';
  }
  return 'ceo';
}

/** CEO intelligence seat — platform member without ops write grants. */
export function isPlatformCeoRole(roleList: string): boolean {
  const roles = parseOrganizationRoles(roleList);
  return roles.includes('member') && !isPlatformOpsRole(roleList) && !isPlatformSupportRole(roleList) && !isPlatformFinanceRole(roleList);
}

export function isPlatformSupportRole(roleList: string): boolean {
  return parseOrganizationRoles(roleList).includes('support') && !isPlatformOpsRole(roleList);
}

export function isPlatformFinanceRole(roleList: string): boolean {
  return parseOrganizationRoles(roleList).includes('finance') && !isPlatformOpsRole(roleList);
}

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
