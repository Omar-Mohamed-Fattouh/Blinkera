import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { indexablePaths, isIndexablePath, pageMetadata } from '../frontend/src/lib/seo';
import { isCrossSiteApiMutation } from '../frontend/src/lib/request-origin';
import sitemap from '../frontend/src/app/sitemap';
import robots from '../frontend/src/app/robots';
import { pickClientMessages } from '../frontend/src/i18n/client-messages';

const root = fileURLToPath(new URL('../frontend/src/app/[locale]/', import.meta.url));

function pages(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return pages(path);
    return entry.name === 'page.tsx' ? [path] : [];
  });
}

describe('search indexing policy', () => {
  it.each(['en', 'ar'])('gives every %s page explicit metadata', async (locale) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const file of pages(root)) {
      const directory = relative(root, resolve(file, '..')).replace(/\\/g, '/');
      if (!directory) continue;
      const route = `/${directory}`;
      expect(readFileSync(file, 'utf8'), route).toContain(`pageMetadata('${route}')`);
      const metadata = await pageMetadata(route)({ params: Promise.resolve({ locale }) });
      expect(typeof metadata.title).toBe('string');
      if (isIndexablePath(`/${locale}${route}`)) {
        expect(metadata.alternates?.canonical).toBe(`/${locale}${route}`);
        expect(metadata.alternates?.languages).toEqual({
          en: `/en${route}`,
          ar: `/ar${route}`,
          'x-default': `/en${route}`
        });
        expect(metadata.robots).toMatchObject({ index: true });
        const title = String(metadata.title);
        const description = String(metadata.description);
        expect(titles.has(title), title).toBe(false);
        expect(descriptions.has(description), description).toBe(false);
        titles.add(title);
        descriptions.add(description);
      } else {
        expect(metadata.robots).toMatchObject({ index: false, follow: false });
        expect(metadata.alternates).toBeNull();
      }
    }
  });

  it('lists only public pages in the sitemap and keeps private pages crawlable for noindex', () => {
    const urls = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(urls).toHaveLength(indexablePaths.length * 2);
    for (const url of urls) expect(isIndexablePath(url), url).toBe(true);
    for (const path of ['/en/projects', '/ar/messages', '/en/admin', '/en/login', '/api/attachments/1', '/en/about/private']) {
      expect(isIndexablePath(path), path).toBe(false);
    }
    expect(robots().rules).toMatchObject([{ allow: '/', disallow: ['/api/'] }]);
  });

  it('sends only client translation namespaces to the browser', () => {
    expect(pickClientMessages({ Common: { a: 'A' }, Admin: { b: 'B' }, Projects: { c: 'C' } }))
      .toEqual({ Common: { a: 'A' } });
  });
});

describe('API request origin checks', () => {
  const request = (path: string, method: string, headers: Record<string, string> = {}) =>
    new Request(`http://localhost:3000${path}`, { method, headers });

  it('accepts same-origin mutations and safe reads', () => {
    expect(isCrossSiteApiMutation(request('/api/notifications', 'PATCH', {
      origin: 'http://localhost:3000',
      'sec-fetch-site': 'same-origin'
    }))).toBe(false);
    expect(isCrossSiteApiMutation(request('/api/notifications', 'GET', {
      origin: 'https://other.example',
      'sec-fetch-site': 'cross-site'
    }))).toBe(false);
  });

  it('rejects cross-site, sibling-site, and malformed origins', () => {
    expect(isCrossSiteApiMutation(request('/api/notifications', 'PATCH', { 'sec-fetch-site': 'cross-site' }))).toBe(true);
    expect(isCrossSiteApiMutation(request('/api/notifications', 'POST', {
      origin: 'https://other.example',
      'sec-fetch-site': 'same-site'
    }))).toBe(true);
    expect(isCrossSiteApiMutation(request('/api/notifications', 'DELETE', { origin: 'null' }))).toBe(true);
    expect(isCrossSiteApiMutation(request('/api/auth/sign-in/google', 'POST', { origin: 'https://other.example' }))).toBe(true);
  });

  it('preserves webhook and authentication handlers with their own verification', () => {
    expect(isCrossSiteApiMutation(request('/api/payments/stripe/webhook', 'POST'))).toBe(false);
    expect(isCrossSiteApiMutation(request('/api/auth/callback/google', 'POST', { 'sec-fetch-site': 'cross-site' }))).toBe(false);
  });
});
