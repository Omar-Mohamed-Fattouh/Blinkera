export const workspaceAreas = ['marketing', 'auth', 'hub', 'customer', 'provider', 'ops'] as const;

export type WorkspaceArea = (typeof workspaceAreas)[number];

/** Keys into the Workspace message namespace */
export const workspaceLabels: Record<WorkspaceArea, 'marketing' | 'auth' | 'hub' | 'customer' | 'provider' | 'ops'> = {
  marketing: 'marketing',
  auth: 'auth',
  hub: 'hub',
  customer: 'customer',
  provider: 'provider',
  ops: 'ops'
};

/** labelKey maps into the Nav / Common message namespaces */
export const workspaceNav: Record<WorkspaceArea, Array<{ href: string; labelKey: string }>> = {
  marketing: [
    { href: '/#how-it-works', labelKey: 'howItWorks' },
    { href: '/projects/new', labelKey: 'submitProject' },
    { href: '/organizations/new', labelKey: 'becomeProvider' },
    { href: '/providers', labelKey: 'providerDirectory' },
    { href: '/login', labelKey: 'signIn' }
  ],
  auth: [
    { href: '/login', labelKey: 'signIn' },
    { href: '/register', labelKey: 'createAccount' }
  ],
  hub: [
    { href: '/account', labelKey: 'workspaces' },
    { href: '/organizations/new', labelKey: 'newOrganization' },
    { href: '/projects/new', labelKey: 'submitProject' }
  ],
  customer: [
    { href: '/projects', labelKey: 'myProjects' },
    { href: '/projects/new', labelKey: 'newProject' },
    { href: '/recommendations', labelKey: 'recommendations' },
    { href: '/agreements', labelKey: 'agreements' },
    { href: '/intake', labelKey: 'describeNeed' },
    { href: '/account', labelKey: 'workspaces' }
  ],
  provider: [
    { href: '/opportunities', labelKey: 'opportunities' },
    { href: '/proposals', labelKey: 'myProposals' },
    { href: '/provider', labelKey: 'companyProfile' },
    { href: '/account', labelKey: 'workspaces' }
  ],
  ops: [
    { href: '/admin', labelKey: 'operationsHome' },
    { href: '/admin/opportunities', labelKey: 'adminOpportunities' },
    { href: '/admin/proposals', labelKey: 'adminProposals' },
    { href: '/admin/commerce', labelKey: 'adminCommerce' },
    { href: '/account', labelKey: 'workspaces' }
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

export function workspaceLabelForKind(kind: string): 'customerLabel' | 'providerLabel' | 'opsLabel' {
  if (kind === 'provider') {
    return 'providerLabel';
  }
  if (kind === 'platform') {
    return 'opsLabel';
  }
  return 'customerLabel';
}
