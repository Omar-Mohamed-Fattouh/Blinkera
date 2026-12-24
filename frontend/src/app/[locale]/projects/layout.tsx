import type { ReactNode } from 'react';
import { readDiscoveryHandoff } from '@/lib/server/discovery-handoff';
import { requireBuyerDiscoveryAccess } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProjectsLayout({ children }: { children: ReactNode }) {
  // Preserve discovery → project continuity when the user still needs a customer org.
  const handoffSessionId = await readDiscoveryHandoff();
  const workspacePath = handoffSessionId
    ? `/projects/new?fromDiscovery=${handoffSessionId}`
    : '/projects';
  // Verified buyers with no company yet must be able to reach /projects/new, where the
  // company is created inline. requireCustomerWorkspace redirected them back to the same
  // page in a loop. Pages under /projects still check their own workspace access.
  await requireBuyerDiscoveryAccess(workspacePath);
  return children;
}
