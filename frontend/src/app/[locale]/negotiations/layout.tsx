import type { ReactNode } from 'react';
import { requireCustomerWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NegotiationsLayout({ children }: { children: ReactNode }) {
  await requireCustomerWorkspace('/negotiations');
  return children;
}
