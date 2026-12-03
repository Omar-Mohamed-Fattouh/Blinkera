import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { getDatabase } from '@blinkera/database';
import { draftSessions } from '@blinkera/database/schema';

export const draftSessionCookieName = 'blinkera_draft_session';
const sessionLifetimeMs = 30 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function getDraftSession(
  db: ReturnType<typeof getDatabase>,
  providedToken: string | undefined
) {
  if (!providedToken || !/^[A-Za-z0-9_-]{43}$/.test(providedToken)) {
    return null;
  }

  const [existingSession] = await db
    .select({ id: draftSessions.id })
    .from(draftSessions)
    .where(and(
      eq(draftSessions.tokenHash, hashToken(providedToken)),
      gt(draftSessions.expiresAt, new Date())
    ))
    .limit(1);

  return existingSession
    ? { id: existingSession.id, token: providedToken, isNew: false }
    : null;
}

export async function getOrCreateDraftSession(
  db: ReturnType<typeof getDatabase>,
  providedToken: string | undefined
) {
  const existingSession = await getDraftSession(db, providedToken);
  if (existingSession) {
    return existingSession;
  }

  const token = randomBytes(32).toString('base64url');
  const [session] = await db
    .insert(draftSessions)
    .values({
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + sessionLifetimeMs)
    })
    .returning({ id: draftSessions.id });

  return { id: session.id, token, isNew: true };
}
