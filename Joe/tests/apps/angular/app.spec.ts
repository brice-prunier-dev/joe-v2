import { expect, test } from '@playwright/test';

test('renders the title', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('Welcome angular');
});
