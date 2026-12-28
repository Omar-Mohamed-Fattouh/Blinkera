import { pageMetadata } from '@/lib/seo';
import { redirectLocalized } from '@/lib/server/locale-redirect';

export default async function ProviderWorkspaceIndex() {
  await redirectLocalized('/provider/workspace/overview');
  return null;
}

export const generateMetadata = pageMetadata('/provider/workspace');
