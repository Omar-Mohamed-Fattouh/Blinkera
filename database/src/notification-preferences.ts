import { eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { notificationPreferences } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export type NotificationCategoryKey = 'deals' | 'payments' | 'support' | 'system';

export type CategoryChannelPrefs = {
  inApp: boolean;
  email: boolean;
  sound: boolean;
};

export type NotificationPreferencesMatrix = Record<NotificationCategoryKey, CategoryChannelPrefs>;

export const DEFAULT_NOTIFICATION_MATRIX: NotificationPreferencesMatrix = {
  deals: { inApp: true, email: true, sound: true },
  payments: { inApp: true, email: true, sound: true },
  support: { inApp: true, email: true, sound: true },
  system: { inApp: true, email: false, sound: false }
};

export type FullNotificationPreferences = {
  userId: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  matrix: NotificationPreferencesMatrix;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  soundEnabled: boolean;
  browserPushEnabled: boolean;
  updatedAt: Date;
};

export function notificationKindToCategory(kind: string): NotificationCategoryKey {
  if (
    kind === 'payment_updated' ||
    kind === 'payout_updated' ||
    kind === 'transaction_updated'
  ) {
    return 'payments';
  }
  if (
    kind === 'support_ticket_created' ||
    kind === 'support_ticket_assigned' ||
    kind === 'support_ticket_updated' ||
    kind === 'dispute_updated'
  ) {
    return 'support';
  }
  if (
    kind === 'opportunity_matched' ||
    kind === 'opportunity_published' ||
    kind === 'proposal_submitted' ||
    kind === 'proposal_shortlisted' ||
    kind === 'proposal_withdrawn' ||
    kind === 'negotiation_message' ||
    kind === 'negotiation_closed' ||
    kind === 'requirement_clarification' ||
    kind === 'chat_unlocked'
  ) {
    return 'deals';
  }
  return 'system';
}

export function parseNotificationMatrix(raw: string | null | undefined): NotificationPreferencesMatrix {
  if (!raw) return structuredClone(DEFAULT_NOTIFICATION_MATRIX);
  try {
    const parsed = JSON.parse(raw) as Partial<Record<NotificationCategoryKey, Partial<CategoryChannelPrefs>>>;
    const keys: NotificationCategoryKey[] = ['deals', 'payments', 'support', 'system'];
    const result = structuredClone(DEFAULT_NOTIFICATION_MATRIX);
    for (const key of keys) {
      const entry = parsed[key];
      if (entry && typeof entry === 'object') {
        if (typeof entry.inApp === 'boolean') result[key].inApp = entry.inApp;
        if (typeof entry.email === 'boolean') result[key].email = entry.email;
        if (typeof entry.sound === 'boolean') result[key].sound = entry.sound;
      }
    }
    return result;
  } catch {
    return structuredClone(DEFAULT_NOTIFICATION_MATRIX);
  }
}

export async function getNotificationPreferences<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
): Promise<{ status: 'ok'; preferences: FullNotificationPreferences }> {
  const [row] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, input.userId))
    .limit(1);

  if (!row) {
    return {
      status: 'ok' as const,
      preferences: {
        userId: input.userId,
        inAppEnabled: true,
        emailEnabled: false,
        matrix: structuredClone(DEFAULT_NOTIFICATION_MATRIX),
        quietHoursEnabled: false,
        quietHoursStart: '22:00',
        quietHoursEnd: '08:00',
        soundEnabled: true,
        browserPushEnabled: false,
        updatedAt: new Date(0)
      }
    };
  }

  return {
    status: 'ok' as const,
    preferences: {
      userId: row.userId,
      inAppEnabled: row.inAppEnabled,
      emailEnabled: row.emailEnabled,
      matrix: parseNotificationMatrix(row.matrixJson),
      quietHoursEnabled: row.quietHoursEnabled,
      quietHoursStart: row.quietHoursStart,
      quietHoursEnd: row.quietHoursEnd,
      soundEnabled: row.soundEnabled,
      browserPushEnabled: row.browserPushEnabled,
      updatedAt: row.updatedAt
    }
  };
}

export async function upsertNotificationPreferences<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    inAppEnabled?: boolean;
    emailEnabled?: boolean;
    matrix?: NotificationPreferencesMatrix;
    quietHoursEnabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    soundEnabled?: boolean;
    browserPushEnabled?: boolean;
  }
) {
  const current = (await getNotificationPreferences(db, { userId: input.userId })).preferences;
  const nextMatrix = input.matrix ?? current.matrix;
  const anyInApp = Object.values(nextMatrix).some((v) => v.inApp);
  const anyEmail = Object.values(nextMatrix).some((v) => v.email);

  const nextInApp = input.inAppEnabled ?? anyInApp;
  const nextEmail = input.emailEnabled ?? anyEmail;
  const nextQuietEnabled = input.quietHoursEnabled ?? current.quietHoursEnabled;
  const nextQuietStart = input.quietHoursStart ?? current.quietHoursStart;
  const nextQuietEnd = input.quietHoursEnd ?? current.quietHoursEnd;
  const nextSound = input.soundEnabled ?? current.soundEnabled;
  const nextBrowserPush = input.browserPushEnabled ?? current.browserPushEnabled;
  const matrixJson = JSON.stringify(nextMatrix);
  const now = new Date();

  await db
    .insert(notificationPreferences)
    .values({
      userId: input.userId,
      inAppEnabled: nextInApp,
      emailEnabled: nextEmail,
      matrixJson,
      quietHoursEnabled: nextQuietEnabled,
      quietHoursStart: nextQuietStart,
      quietHoursEnd: nextQuietEnd,
      soundEnabled: nextSound,
      browserPushEnabled: nextBrowserPush,
      updatedAt: now
    })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: {
        inAppEnabled: nextInApp,
        emailEnabled: nextEmail,
        matrixJson,
        quietHoursEnabled: nextQuietEnabled,
        quietHoursStart: nextQuietStart,
        quietHoursEnd: nextQuietEnd,
        soundEnabled: nextSound,
        browserPushEnabled: nextBrowserPush,
        updatedAt: now
      }
    });

  return getNotificationPreferences(db, { userId: input.userId });
}
