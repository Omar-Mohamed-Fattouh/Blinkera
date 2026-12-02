import { expect, test } from '@playwright/test';

test.describe('public route smokes', () => {
  test('home loads with Blinkera brand signal', async ({ page }) => {
    await page.goto('/en');
    await expect(page.getByText(/blinkera/i).first()).toBeVisible();
  });

  test('how-it-works loads', async ({ page }) => {
    await page.goto('/en/how-it-works');
    await expect(page.getByRole('heading').first()).toBeVisible();
  });

  test('login form is reachable', async ({ page }) => {
    await page.goto('/en/login');
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
  });

  test('Arabic marketing page sets RTL direction', async ({ page }) => {
    await page.goto('/ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
});
