import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:3000';

/** End-to-end tests: they run in a browser against the production build of the app. */
export default defineConfig({
  testDir: '../../tests/apps/nextjs',
  outputDir: './test-output/playwright',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  reporter: 'list',
  use: { baseURL, trace: 'on-first-retry' },
  webServer: {
    command: 'npx nx run nextjs:start',
    url: baseURL,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
