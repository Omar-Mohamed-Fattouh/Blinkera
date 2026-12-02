import { NextResponse } from 'next/server';
import { parseDatabaseEnvironment, sandboxPaymentConfirmEnabled } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { processSandboxWebhook } from '@blinkera/database/payments';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!sandboxPaymentConfirmEnabled()) {
    return NextResponse.json(
      {
        error: 'sandbox_confirm_disabled',
        message:
          'Sandbox payment confirmation is disabled. Set BLINKERA_SANDBOX_AUTO_CONFIRM=true in non-production only.'
      },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null) as {
    idempotencyKey?: string;
    paymentIntentId?: string;
    eventType?: 'payment.succeeded' | 'payment.failed';
    signature?: string;
  } | null;

  if (!body?.idempotencyKey || !body.paymentIntentId || !body.eventType || !body.signature) {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  }

  const result = await processSandboxWebhook(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    {
      idempotencyKey: body.idempotencyKey,
      paymentIntentId: body.paymentIntentId,
      eventType: body.eventType,
      signature: body.signature
    }
  );

  if (result.status === 'invalid') {
    return NextResponse.json({ error: result.reason }, { status: 400 });
  }
  if (result.status === 'not_found') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (result.status === 'duplicate') {
    return NextResponse.json({ status: 'duplicate' }, { status: 200 });
  }

  return NextResponse.json({ status: 'ok', paymentStatus: result.intent?.status }, { status: 200 });
}
