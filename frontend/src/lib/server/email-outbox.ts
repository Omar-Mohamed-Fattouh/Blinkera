import 'server-only';
import { desc, eq, or, sql } from 'drizzle-orm';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { emailMessages } from '@blinkera/database/schema';

export type LocalOutboxOtp = {
  otp: string;
  purpose: string;
  createdAt: Date;
  usedFallback: boolean;
  mailtrapSandbox: boolean;
};

/** Dev-only helper: read the latest stored OTP body for a recipient. */
export async function readLatestLocalOutboxOtp(email: string): Promise<LocalOutboxOtp | null> {
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  const trimmed = email.trim();
  if (!trimmed) {
    return null;
  }
  const recipient = trimmed.toLowerCase();

  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const [row] = await database
    .select({
      body: emailMessages.body,
      purpose: emailMessages.purpose,
      createdAt: emailMessages.createdAt
    })
    .from(emailMessages)
    .where(or(
      eq(emailMessages.recipient, trimmed),
      eq(emailMessages.recipient, recipient),
      sql`lower(${emailMessages.recipient}) = ${recipient}`
    ))
    .orderBy(desc(emailMessages.createdAt))
    .limit(1);

  if (!row?.body) {
    return null;
  }

  const otpMatch = row.body.match(/\b(\d{6})\b/);
  if (!otpMatch?.[1]) {
    return null;
  }

  return {
    otp: otpMatch[1],
    purpose: row.purpose,
    createdAt: row.createdAt,
    usedFallback: row.body.includes('[resend-fallback]') || row.body.includes('[mailtrap-fallback]'),
    mailtrapSandbox: row.body.includes('[mailtrap-sandbox:')
  };
}
