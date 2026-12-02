import type { ReactNode } from 'react';
import { requireCustomerWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProjectsLayout({ children }: { children: ReactNode }) {
  await requireCustomerWorkspace('/projects');
  return children;
}
