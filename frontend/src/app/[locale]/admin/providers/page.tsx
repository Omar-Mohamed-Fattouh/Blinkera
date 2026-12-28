import { pageMetadata } from '@/lib/seo';
import { EcoFrame } from '@/components/provider-ecosystem/EcoFrame';
import { OperationsProviders } from './OperationsProviders';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminProvidersPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ provider?: string | string[]; opportunity?: string | string[] }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const provider = typeof query.provider === 'string' ? query.provider : '';
  const opportunity = typeof query.opportunity === 'string' ? query.opportunity : '';
  return (
    <EcoFrame
      locale={locale}
      path="/admin/providers"
      area="ops"
      title={['Provider management', 'إدارة الموردين']}
      lede={[
        'Review providers, manage opportunity matching, and configure provider services.',
        'راجع الموردين وأدر مطابقة الفرص واضبط خدمات الموردين.'
      ]}
    >
      <OperationsProviders
        key={`${provider}|${opportunity}`}
        initialProvider={provider}
        initialOpportunity={opportunity}
      />
    </EcoFrame>
  );
}

export const generateMetadata = pageMetadata('/admin/providers');
