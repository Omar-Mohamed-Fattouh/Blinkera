import { expect, test } from '@playwright/test';

test('provider APIs reject unauthenticated and cross-site requests', async ({ request, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  for (const operation of ['getProviderEcoWorkspace', 'listEcoOpportunities', 'listEcoOpsProviders', 'getEcoProviderBilling']) {
    const response = await request.post('/api/provider-ecosystem', {
      headers: { origin },
      data: { operation, args: [] }
    });
    expect(response.status()).toBe(401);
  }
  const crossSite = await request.post('/api/provider-ecosystem', {
    headers: { origin: 'https://untrusted.example' },
    data: { operation: 'getProviderEcoWorkspace', args: [] }
  });
  expect(crossSite.status()).toBe(403);
  const assistant = await request.post('/api/provider-ecosystem/assistant', {
    headers: { origin },
    data: { task: 'complete_profile', locale: 'en' }
  });
  expect(assistant.status()).toBe(401);
});

test('provider workspace requires sign-in in English and Arabic', async ({ page }) => {
  for (const locale of ['en', 'ar']) {
    await page.goto(`/${locale}/provider/workspace/overview`);
    await expect(page).toHaveURL(/\/(login|join|account)(\?|$)/);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
  }
});

test.describe('authenticated provider workspace', () => {
  const storageState = process.env.BLINKERA_E2E_PROVIDER_STORAGE_STATE;
  test.skip(!storageState, 'Set BLINKERA_E2E_PROVIDER_STORAGE_STATE to a signed-in provider session.');
  if (storageState) test.use({ storageState });

  for (const locale of ['en', 'ar'] as const) {
    test(`provider sections load in ${locale}`, async ({ page }) => {
      await page.setViewportSize(locale === 'ar' ? { width: 390, height: 844 } : { width: 1440, height: 900 });
      for (const section of ['overview', 'profile', 'catalog', 'capabilities', 'experience', 'portfolio', 'verification', 'opportunities', 'deals', 'assistant', 'billing']) {
        const response = await page.goto(`/${locale}/provider/workspace/${section}`);
        expect(response?.status()).toBe(200);
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
        const workspace = page.locator('[class*="ecosystem"][dir]').first();
        await expect(workspace).toBeVisible();
        await expect(workspace.getByText(/^(Loading…|جارٍ التحميل…)$/)).toHaveCount(0);
        await expect(workspace.locator('[role="alert"]')).toHaveCount(0);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
        expect(overflow).toBe(false);
      }
    });
  }
});
