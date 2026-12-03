import type { ReactNode } from 'react';
import { requirePlatformOpsWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePlatformOpsWorkspace('/admin');
  return children;
}
