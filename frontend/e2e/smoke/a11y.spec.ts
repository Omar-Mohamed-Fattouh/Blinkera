import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = [
  { path: '/en', name: 'home EN' },
  { path: '/en/login', name: 'login EN' },
  { path: '/en/how-it-works', name: 'how-it-works EN' },
  { path: '/ar', name: 'home AR' }
] as const;

for (const pageCase of pages) {
  test(`axe critical/serious: ${pageCase.name}`, async ({ page }) => {
    await page.goto(pageCase.path);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const blocking = results.violations.filter((violation) => (
      violation.impact === 'critical' || violation.impact === 'serious'
    ));

    expect(
      blocking,
      blocking.map((violation) => `${violation.id}: ${violation.help}`).join('\n')
    ).toEqual([]);
  });
}
