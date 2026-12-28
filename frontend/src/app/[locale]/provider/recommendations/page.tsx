import { pageMetadata } from '@/lib/seo';
import { redirectLocalized } from '@/lib/server/locale-redirect';

export const dynamic = 'force-dynamic';

export default async function LegacyProviderPage() {
  await redirectLocalized('/provider/workspace/opportunities');
  return null;
}

export const generateMetadata = pageMetadata('/provider/recommendations');
