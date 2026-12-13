import { defineConfig } from '@playwright/test';

/** Unit tests: they run in Node, without a browser. */
export default defineConfig({
  testDir: '../../tests/libs/shared_models',
  outputDir: './test-output/playwright',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  reporter: 'list',
});
