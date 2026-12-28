import { expect, test } from '@playwright/test';

test.describe('search metadata and security headers', () => {
  for (const locale of ['en', 'ar']) {
    test(`${locale} public pages have unique metadata`, async ({ request }) => {
      const titles = new Set<string>();
      for (const path of ['', '/how-it-works', '/for-buyers', '/for-providers', '/about', '/faq']) {
        const response = await request.get(`/${locale}${path}`);
        expect(response.status()).toBe(200);
        const html = await response.text();
        const title = html.match(/<title>(.*?)<\/title>/s)?.[1];
        expect(title).toBeTruthy();
        expect(titles.has(title ?? '')).toBe(false);
        titles.add(title ?? '');
        const canonical = html.match(/<link[^>]+rel="canonical"[^>]*>/)?.[0] ?? '';
        const href = canonical.match(/href="([^"]+)"/)?.[1];
        expect(href).toBeTruthy();
        expect(new URL(href!).pathname).toBe(`/${locale}${path}`);
        // HTML attribute names are case-insensitive; React serializes this one as hrefLang.
        expect(html).toMatch(/hreflang="ar"/i);
        expect(html).toMatch(/hreflang="en"/i);
        expect(html).toMatch(/hreflang="x-default"/i);
        expect(response.headers()['x-robots-tag']).toBeUndefined();
        expect(response.headers()['x-content-type-options']).toBe('nosniff');
      }
    });

    test(`${locale} private pages are excluded from indexing`, async ({ request }) => {
      for (const path of ['/login', '/register', '/projects', '/messages', '/notifications']) {
        const response = await request.get(`/${locale}${path}`, { maxRedirects: 0 });
        expect(response.headers()['x-robots-tag']).toContain('noindex');
      }
    });
  }

  test('sitemap contains only public pages', async ({ request }) => {
    const response = await request.get('/sitemap.xml');
    expect(response.status()).toBe(200);
    const xml = await response.text();
    const locations = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]!).pathname);
    expect(locations).toContain('/en');
    expect(locations).toContain('/ar');
    for (const location of locations) {
      expect(location).not.toMatch(/\/(projects|messages|notifications|admin|account|login|register)(\/|$)/);
    }
    const robots = await request.get('/robots.txt');
    expect(await robots.text()).toContain('Sitemap:');
  });

  test('cross-site API mutations are rejected', async ({ request }) => {
    const response = await request.patch('/api/notifications', {
      headers: { origin: 'https://other.example', 'sec-fetch-site': 'cross-site' },
      data: { action: 'mark_all_read' }
    });
    expect(response.status()).toBe(403);
  });
});
