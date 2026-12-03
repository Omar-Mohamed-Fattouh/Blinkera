import type { ReactNode } from 'react';
import { readDiscoveryHandoff } from '@/lib/server/discovery-handoff';
import { requireCustomerWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProjectsLayout({ children }: { children: ReactNode }) {
  // Preserve discovery → project continuity when the user still needs a customer org.
  const handoffSessionId = await readDiscoveryHandoff();
  const workspacePath = handoffSessionId
    ? `/projects/new?fromDiscovery=${handoffSessionId}`
    : '/projects';
  await requireCustomerWorkspace(workspacePath);
  return children;
}
