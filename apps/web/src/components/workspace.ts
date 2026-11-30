export const workspaceAreas = ['marketing', 'auth', 'hub', 'customer', 'provider', 'ops'] as const;

export type WorkspaceArea = (typeof workspaceAreas)[number];

export const workspaceLabels: Record<WorkspaceArea, string> = {
  marketing: 'Public site',
  auth: 'Account access',
  hub: 'Workspace hub',
  customer: 'Customer workspace',
  provider: 'Provider workspace',
  ops: 'Operations'
};

export const workspaceNav: Record<WorkspaceArea, Array<{ href: string; label: string }>> = {
  marketing: [
    { href: '/#how-it-works', label: 'How it works' },
    { href: '/providers', label: 'Provider directory' },
    { href: '/login', label: 'Sign in' }
  ],
  auth: [
    { href: '/login', label: 'Sign in' },
    { href: '/register', label: 'Create account' }
  ],
  hub: [
    { href: '/account', label: 'Workspaces' },
    { href: '/organizations/new', label: 'New organization' }
  ],
  customer: [
    { href: '/projects', label: 'My projects' },
    { href: '/projects/new', label: 'New project' },
    { href: '/account', label: 'Switch workspace' }
  ],
  provider: [
    { href: '/opportunities', label: 'Opportunities' },
    { href: '/proposals', label: 'My proposals' },
    { href: '/provider', label: 'Company profile' },
    { href: '/account', label: 'Switch workspace' }
  ],
  ops: [
    { href: '/admin', label: 'Operations home' },
    { href: '/admin/opportunities', label: 'Opportunities' },
    { href: '/admin/proposals', label: 'Proposals' },
    { href: '/account', label: 'Switch workspace' }
  ]
};

export function workspaceHomeForKind(kind: string): string {
  if (kind === 'provider') {
    return '/opportunities';
  }
  if (kind === 'platform') {
    return '/admin';
  }
  return '/projects';
}

export function workspaceLabelForKind(kind: string): string {
  if (kind === 'provider') {
    return 'Provider workspace';
  }
  if (kind === 'platform') {
    return 'Operations';
  }
  return 'Customer workspace';
}
