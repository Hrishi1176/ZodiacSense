import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.PLAYWRIGHT_PORT || '3105';
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `${BASE_URL}/en`,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/zodiacsense_test',
      NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET || 'ci_test_only_secret_at_least_32_chars_long',
      NEXTAUTH_URL: BASE_URL,
      GROK_API_KEY: process.env.GROK_API_KEY || 'gsk_ci_mock_key',
    },
  },
});
