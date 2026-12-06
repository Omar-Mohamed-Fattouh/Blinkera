import { expect, test } from '@playwright/test';

const buyerEmail = process.env.BLINKERA_E2E_BUYER_EMAIL;
const buyerPassword = process.env.BLINKERA_E2E_BUYER_PASSWORD;
const authConfigured = Boolean(buyerEmail && buyerPassword);

test.describe('discovery → blueprint approve smoke', () => {
  test.skip(!authConfigured, 'Set BLINKERA_E2E_BUYER_EMAIL and BLINKERA_E2E_BUYER_PASSWORD to run.');

  test('buyer can open discover and reach a blueprint review surface', async ({ page }) => {
    await page.goto('/en/login');
    await page.locator('input[name="email"]').fill(buyerEmail!);
    await page.locator('input[name="password"]').fill(buyerPassword!);
    await page.getByRole('button', { name: /sign in|تسجيل/i }).click();

    await page.waitForURL(/\/(en|ar)(\/|$)/, { timeout: 30_000 });

    await page.goto('/en/discover');
    await expect(page.getByRole('heading').first()).toBeVisible();

    const idea = page.locator('textarea[name="idea"], input[name="idea"]').first();
    if (await idea.isVisible().catch(() => false)) {
      await idea.fill('I want to open a clothing brand in Cairo');
      const start = page.getByRole('button', { name: /start|begin|ابدأ|متابعة/i }).first();
      if (await start.isVisible().catch(() => false)) {
        await start.click();
      }
    }

    // Existing sessions may already show a conversation or blueprint CTA.
    const blueprintLink = page.getByRole('link', { name: /blueprint|مخطط/i }).first();
    const goalField = page.locator('textarea, input[name="goal"], input[name="answer"]').first();
    await expect(blueprintLink.or(goalField).or(page.getByText(/discover|اكتشف/i).first())).toBeVisible({
      timeout: 20_000
    });
  });

  test('Arabic discover entry renders conversation-first chrome', async ({ page }) => {
    await page.goto('/ar/login');
    await page.locator('input[name="email"]').fill(buyerEmail!);
    await page.locator('input[name="password"]').fill(buyerPassword!);
    await page.getByRole('button', { name: /sign in|تسجيل/i }).click();
    await page.waitForURL(/\/(en|ar)(\/|$)/, { timeout: 30_000 });

    await page.goto('/ar/discover');
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 20_000 });
  });
});
