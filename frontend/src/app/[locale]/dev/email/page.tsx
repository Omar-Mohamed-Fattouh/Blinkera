import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Development email outbox UI is disabled until real email verification/SMTP ships.
 * Keep the route file so old bookmarks 404 instead of exposing local verify links.
 */
export default async function DevelopmentEmailPage() {
  notFound();
}
