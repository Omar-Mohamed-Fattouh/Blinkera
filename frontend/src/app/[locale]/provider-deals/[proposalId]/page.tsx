import { pageMetadata } from '@/lib/seo';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { EcoFrame } from '@/components/provider-ecosystem/EcoFrame';
import { DealDetail } from '@/components/provider-ecosystem/DealDetail';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderDealPage({
  params
}: {
  params: Promise<{ locale: string; proposalId: string }>;
}) {
  const { locale, proposalId } = await params;
  if (!z.uuid().safeParse(proposalId).success) notFound();
  return (
    <EcoFrame
      locale={locale}
      path={`/provider-deals/${proposalId}`}
      area="shared"
      title={['Deal details', 'تفاصيل الصفقة']}
    >
      <DealDetail proposalId={proposalId} />
    </EcoFrame>
  );
}

export const generateMetadata = pageMetadata('/provider-deals/[proposalId]');
