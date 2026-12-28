import { pageMetadata } from '@/lib/seo';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Local outbox UI removed — verification codes are emailed via Resend. */
export default async function DevelopmentEmailPage() {
  notFound();
}

export const generateMetadata = pageMetadata('/dev/email');
