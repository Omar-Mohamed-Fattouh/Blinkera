import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { processStripeWebhookEvent } from '@blinkera/database/platform-billing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return Response.json({ error: 'Missing stripe-signature header.' }, { status: 400 });
  }

  const rawBody = await request.text();
  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  let result: Awaited<ReturnType<typeof processStripeWebhookEvent>>;
  try {
    result = await processStripeWebhookEvent(db, { rawBody, signature });
  } catch {
    console.error('[stripe-webhook] processing_failed');
    return Response.json({ error: 'Webhook processing failed. Retry later.' }, { status: 503 });
  }

  if (result.status === 'invalid') {
    return Response.json({ error: result.reason }, { status: 400 });
  }
  if (result.status === 'retry') {
    return Response.json({ error: result.reason }, { status: 503 });
  }

  // Acknowledge only completed or previously completed events.
  return Response.json({
    received: true,
    status: result.status,
    eventId: result.eventId,
    outcome: 'outcome' in result ? result.outcome : undefined
  });
}
