import type { ReactNode } from 'react';
import { requireProviderWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function OpportunitiesLayout({ children }: { children: ReactNode }) {
  await requireProviderWorkspace('/opportunities');
  return children;
}
