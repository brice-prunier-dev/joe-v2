import { expect, test } from '@playwright/test';

test('renders the page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('Welcome @org/nextjs');
});

test('GET /api/hello answers', async ({ request }) => {
  const response = await request.get('/api/hello');
  expect(response.ok()).toBe(true);
  expect(await response.text()).toBe('Hello, from API!');
});
