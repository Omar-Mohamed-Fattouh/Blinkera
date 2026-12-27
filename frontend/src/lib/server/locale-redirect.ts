import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { userMessage } from '@/lib/user-message';

export async function redirectLocalized(href: string): Promise<never> {
  const locale = await getLocale();
  redirect({ href, locale });
  throw new Error('Localized redirect did not terminate the request.');
}

export async function redirectWithMessage(
  path: string,
  key: 'error' | 'notice',
  message: string
): Promise<never> {
  const locale = await getLocale();
  const safe = message.startsWith('flash.')
    ? message
    : userMessage(message, locale, key === 'error' ? 'error' : 'success');

  const hashIndex = path.indexOf('#');
  const base = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : '';
  const separator = base.includes('?') ? (base.endsWith('?') || base.endsWith('&') ? '' : '&') : '?';
  return redirectLocalized(`${base}${separator}${key}=${encodeURIComponent(safe.slice(0, 300))}${hash}`);
}
