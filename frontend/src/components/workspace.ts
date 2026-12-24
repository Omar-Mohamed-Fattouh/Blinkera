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

type NavLink = { href: string; labelKey: string };

/** Used when a signed-in user hits a public/marketing shell */
export const marketingSignedInNav: NavLink[] = [
  { href: '/account', labelKey: 'workspaces' },
  { href: '/projects/new', labelKey: 'submitProject' }
];

export function marketingSignedInNavForRole(
  workspaceArea: 'customer' | 'provider' | 'ops' | 'hub' = 'hub',
  staffMode: 'ops' | 'ceo' | 'finance' | 'support' = 'ops'
): NavLink[] {
  if (workspaceArea === 'ops') {
    if (staffMode === 'ceo') {
      return [{ href: '/blinkera-ceo', labelKey: 'ceoCenter' }];
    }
    if (staffMode === 'finance') {
      return [{ href: '/finance', labelKey: 'finance' }];
    }
    if (staffMode === 'support') {
      return [{ href: '/ops/inbox', labelKey: 'opsInbox' }];
    }
    return [
      { href: '/platform', labelKey: 'platformHome' },
      { href: '/admin', labelKey: 'operationsHome' }
    ];
  }
  if (workspaceArea === 'provider') {
    return [
      { href: '/opportunities', labelKey: 'opportunities' },
      { href: '/proposals', labelKey: 'myProposals' }
    ];
  }
  if (workspaceArea === 'customer') {
    return [
      { href: '/projects', labelKey: 'myProjects' },
      { href: '/projects/new', labelKey: 'submitProject' }
    ];
  }
  return [{ href: '/account', labelKey: 'workspaces' }];
}

/** labelKey maps into the Nav / Common message namespaces */
export const workspaceNav: Record<WorkspaceArea, NavLink[]> = {
  marketing: [
    { href: '/how-it-works', labelKey: 'howItWorks' },
    { href: '/for-buyers', labelKey: 'forBuyers' },
    { href: '/for-providers', labelKey: 'forProviders' },
    { href: '/start', labelKey: 'startJourney' }
  ],
  auth: [],
  hub: [
    { href: '/account', labelKey: 'workspaces' },
    { href: '/projects/new', labelKey: 'submitProject' }
  ],
  customer: [
    { href: '/notifications', labelKey: 'notifications' },
    { href: '/support', labelKey: 'support' },
    { href: '/messages', labelKey: 'messages' },
    { href: '/account/profile', labelKey: 'myProfile' },
    { href: '/account/company-profile', labelKey: 'companyProfile' },
    { href: '/account/preferences', labelKey: 'notifications' },
    { href: '/projects', labelKey: 'myProjects' },
    { href: '/projects/new', labelKey: 'newProject' },
    { href: '/clarifications', labelKey: 'clarifications' },
    { href: '/recommendations', labelKey: 'recommendations' },
    { href: '/negotiations', labelKey: 'negotiations' },
    { href: '/agreements', labelKey: 'agreements' },
    { href: '/account/finance', labelKey: 'accountFinance' },
    { href: '/intake', labelKey: 'describeNeed' },
    { href: '/account', labelKey: 'workspaces' }
  ],
  provider: [
    { href: '/notifications', labelKey: 'notifications' },
    { href: '/support', labelKey: 'support' },
    { href: '/messages', labelKey: 'messages' },
    { href: '/opportunities', labelKey: 'opportunities' },
    { href: '/proposals', labelKey: 'myProposals' },
    { href: '/provider', labelKey: 'companyProfile' },
    { href: '/account/finance', labelKey: 'accountFinance' },
    { href: '/account', labelKey: 'workspaces' }
  ],
  ops: [
    { href: '/platform', labelKey: 'platformHome' },
    { href: '/admin', labelKey: 'operationsHome' },
    { href: '/ops/inbox', labelKey: 'opsInbox' },
    { href: '/messages', labelKey: 'messages' },
    { href: '/ops/audit', labelKey: 'commercialAudit' },
    { href: '/admin/opportunities', labelKey: 'adminOpportunities' },
    { href: '/admin/proposals', labelKey: 'adminProposals' },
    { href: '/admin/commerce', labelKey: 'adminCommerce' },
    { href: '/admin/platform', labelKey: 'platformAdmin' },
    { href: '/finance', labelKey: 'finance' },
    { href: '/blinkera-ceo', labelKey: 'ceoCenter' },
    { href: '/notifications', labelKey: 'notifications' },
    { href: '/account', labelKey: 'workspaces' }
  ]
};

/** Role-aware platform staff links (SiteHeader / legacy shells). Ops-only destinations omitted for finance/support/CEO. */
export const platformStaffNavByMode: Record<'ops' | 'ceo' | 'finance' | 'support', NavLink[]> = {
  ops: workspaceNav.ops,
  finance: [
    { href: '/finance', labelKey: 'finance' },
    { href: '/ops/audit', labelKey: 'commercialAudit' },
    { href: '/blinkera-ceo', labelKey: 'ceoCenter' },
    { href: '/notifications', labelKey: 'notifications' },
    { href: '/account', labelKey: 'workspaces' }
  ],
  support: [
    { href: '/ops/inbox', labelKey: 'opsInbox' },
    { href: '/messages', labelKey: 'messages' },
    { href: '/support', labelKey: 'support' },
    { href: '/notifications', labelKey: 'notifications' },
    { href: '/account', labelKey: 'workspaces' }
  ],
  ceo: [
    { href: '/blinkera-ceo', labelKey: 'ceoCenter' },
    { href: '/notifications', labelKey: 'notifications' },
    { href: '/account', labelKey: 'workspaces' }
  ]
};

export function workspaceHomeForKind(kind: string): string {
  if (kind === 'provider') {
    return '/opportunities';
  }
  if (kind === 'platform') {
    return '/platform';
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
