import { cookies } from 'next/headers';
import { signupIntentSchema, type SignupIntent } from '@blinkera/contracts/auth';

export const SIGNUP_INTENT_COOKIE = 'blinkera_signup_intent';

export async function readSignupIntent(): Promise<SignupIntent | null> {
  const jar = await cookies();
  const raw = jar.get(SIGNUP_INTENT_COOKIE)?.value;
  const parsed = signupIntentSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function writeSignupIntent(intent: SignupIntent): Promise<void> {
  const jar = await cookies();
  jar.set(SIGNUP_INTENT_COOKIE, intent, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 14
  });
}

export async function clearSignupIntent(): Promise<void> {
  const jar = await cookies();
  jar.delete(SIGNUP_INTENT_COOKIE);
}

export function organizationPathForIntent(intent: SignupIntent): string {
  return `/organizations/new?kind=${intent}`;
}

export function workspaceHomeForIntent(intent: SignupIntent): string {
  return intent === 'provider' ? '/provider' : '/projects/new';
}
