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
  const result = await processStripeWebhookEvent(db, { rawBody, signature });

  if (result.status === 'invalid') {
    return Response.json({ error: result.reason }, { status: 400 });
  }

  // Always 200 for duplicate/ok so Stripe does not retry endlessly.
  return Response.json({
    received: true,
    status: result.status,
    eventId: result.eventId,
    outcome: 'outcome' in result ? result.outcome : undefined
  });
}
