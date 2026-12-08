import { defineConfig, devices } from '@playwright/test';
import { BASE_URL, E2E_DB } from './e2e/helpers';

/**
 * The race spec under WebKit, the engine C5 was browser-tested on. Run explicitly:
 *   pnpm exec playwright test -c playwright.webkit.config.ts
 * `pnpm e2e` itself stays Chromium-only (playwright.config.ts).
 */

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
    // Runs in this file's directory. The reset sees the same DB_PATH as the server (env below).
    command: 'node e2e/reset-db.mjs && pnpm start',
    url: `${BASE_URL}/api/auth/me`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'pipe',
    env: { PORT: '3100', DB_PATH: E2E_DB },
  },
});
