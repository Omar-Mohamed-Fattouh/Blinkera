import { cookies } from 'next/headers';
import { z } from 'zod';

export const DISCOVERY_HANDOFF_COOKIE = 'blinkera_from_discovery';

const sessionIdSchema = z.uuid();

export async function writeDiscoveryHandoff(sessionId: string): Promise<void> {
  const parsed = sessionIdSchema.safeParse(sessionId);
  if (!parsed.success) {
    return;
  }
  const jar = await cookies();
  jar.set(DISCOVERY_HANDOFF_COOKIE, parsed.data, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 6
  });
}

export async function readDiscoveryHandoff(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(DISCOVERY_HANDOFF_COOKIE)?.value;
  const parsed = sessionIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function clearDiscoveryHandoff(): Promise<void> {
  const jar = await cookies();
  jar.delete(DISCOVERY_HANDOFF_COOKIE);
}
