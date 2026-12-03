import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';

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
  const separator = path.includes('?') ? '&' : '?';
  return redirectLocalized(`${path}${separator}${key}=${encodeURIComponent(message.slice(0, 180))}`);
}
