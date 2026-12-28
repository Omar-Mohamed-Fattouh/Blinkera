import { pageMetadata } from '@/lib/seo';
import { EcoFrame } from '@/components/provider-ecosystem/EcoFrame';
import { ProviderStart } from '@/components/provider-ecosystem/ProviderStart';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderStartPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ invitation?: string | string[]; invitationId?: string | string[] }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const raw = query.invitation ?? query.invitationId;
  const invitationId = typeof raw === 'string' && raw.length <= 128 ? raw : undefined;
  return (
    <EcoFrame
      locale={locale}
      path={invitationId ? `/provider-start?invitation=${encodeURIComponent(invitationId)}` : '/provider-start'}
      area="account"
      title={['Become a provider', 'انضم كمورد']}
      lede={['Register your professional or business profile, or join an existing provider organization.', 'سجّل ملفك المهني أو التجاري، أو انضم إلى مؤسسة مورد قائمة.']}
    >
      <ProviderStart invitationId={invitationId} />
    </EcoFrame>
  );
}

export const generateMetadata = pageMetadata('/provider-start');
