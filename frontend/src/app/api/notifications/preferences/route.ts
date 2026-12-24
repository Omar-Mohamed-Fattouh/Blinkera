import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  getNotificationPreferences,
  upsertNotificationPreferences
} from '@blinkera/database/notification-preferences';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function db() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

const channelSchema = z.object({
  inApp: z.boolean(),
  email: z.boolean(),
  sound: z.boolean()
});

const putSchema = z.object({
  matrix: z
    .object({
      deals: channelSchema,
      payments: channelSchema,
      support: channelSchema,
      system: channelSchema
    })
    .optional(),
  quietHoursEnabled: z.boolean().optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  soundEnabled: z.boolean().optional(),
  browserPushEnabled: z.boolean().optional()
});

export async function GET() {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const res = await getNotificationPreferences(db(), { userId: access.userId });
  return NextResponse.json({ preferences: res.preferences });
}

export async function PUT(request: Request) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const parsed = putSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid preferences payload.' }, { status: 400 });
  }

  const res = await upsertNotificationPreferences(db(), {
    userId: access.userId,
    ...parsed.data
  });
  return NextResponse.json({ preferences: res.preferences });
}
