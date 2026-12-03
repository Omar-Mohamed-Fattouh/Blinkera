import type { WorkspaceArea } from '../../components/workspace';

/** Map active organization kind to DashboardShell area for CFM/message pages. */
export function dashboardAreaForOrganizationKind(
  kind: string | null | undefined
): Exclude<WorkspaceArea, 'marketing' | 'auth'> {
  if (kind === 'provider') {
    return 'provider';
  }
  if (kind === 'platform') {
    return 'ops';
  }
  if (kind === 'customer') {
    return 'customer';
  }
  return 'hub';
}
