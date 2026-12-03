import type { ReactNode } from 'react';
import { requireProviderWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderLayout({ children }: { children: ReactNode }) {
  await requireProviderWorkspace('/provider');
  return children;
}
