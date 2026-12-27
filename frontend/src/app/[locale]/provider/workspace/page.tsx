import { redirectLocalized } from '@/lib/server/locale-redirect';

export default async function ProviderWorkspaceIndex() {
  await redirectLocalized('/provider/workspace/overview');
  return null;
}
