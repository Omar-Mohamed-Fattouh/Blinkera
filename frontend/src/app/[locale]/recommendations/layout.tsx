import type { ReactNode } from 'react';
import { requireBuyerDiscoveryAccess } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function RecommendationsLayout({ children }: { children: ReactNode }) {
  await requireBuyerDiscoveryAccess('/recommendations');
  return children;
}
