import { defineConfig, devices } from '@playwright/test';
import { E2E_DB, resetE2eDb } from './e2e/global-setup';
import { BASE_URL } from './e2e/helpers';

// The runner loads this file before it starts webServer; workers load it again with TEST_WORKER_INDEX set.
if (process.env.TEST_WORKER_INDEX === undefined) resetE2eDb();

export default defineConfig({
  testDir: './e2e',
  // One teacher account and one database: run specs one after another.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm start',
    url: `${BASE_URL}/api/auth/me`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'pipe',
    env: { PORT: '3100', DB_PATH: `./${E2E_DB}` },
  },
});
