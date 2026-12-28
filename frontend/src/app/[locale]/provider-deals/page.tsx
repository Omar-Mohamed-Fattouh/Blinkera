import { pageMetadata } from '@/lib/seo';
import { EcoFrame } from '@/components/provider-ecosystem/EcoFrame';
import { SharedDeals } from '@/components/provider-ecosystem/SharedDeals';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderDealsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ opportunity?: string | string[] }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const initialOpportunity = typeof query.opportunity === 'string' ? query.opportunity : null;
  return (
    <EcoFrame
      locale={locale}
      path="/provider-deals"
      area="shared"
      title={['Proposals and deals', 'العروض والصفقات']}
      lede={[
        'Manage opportunity requirements, compare proposals, and follow agreements.',
        'أدر متطلبات الفرص وقارن العروض وتابع الاتفاقيات.'
      ]}
    >
      <SharedDeals initialOpportunity={initialOpportunity} />
    </EcoFrame>
  );
}

export const generateMetadata = pageMetadata('/provider-deals');
