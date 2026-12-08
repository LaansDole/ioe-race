import { defineConfig, devices } from '@playwright/test';
import { E2E_DB, resetE2eDb } from './e2e/global-setup';
import { BASE_URL } from './e2e/helpers';

/**
 * The race spec under WebKit, the engine C5 was browser-tested on. Run explicitly:
 *   pnpm exec playwright test -c playwright.webkit.config.ts
 * `pnpm e2e` itself stays Chromium-only (playwright.config.ts).
 */

if (process.env.TEST_WORKER_INDEX === undefined) resetE2eDb();

export default defineConfig({
  testDir: './e2e',
  testMatch: /race\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }],
  webServer: {
    command: 'pnpm start',
    url: `${BASE_URL}/api/auth/me`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'pipe',
    env: { PORT: '3100', DB_PATH: `./${E2E_DB}` },
  },
});
