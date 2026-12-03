import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 30_000,
  // CI keeps an HTML report for the artifact of a failed run (D13).
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
});
