import { rmSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Screenshot harness for the design polish run (brief 2026-12-08).
 * NOT part of `pnpm e2e`: separate testDir, separate port (3300), throwaway database.
 *
 *   SHOT_DIR=docs/screenshots/before pnpm exec playwright test -c docs/design/capture/playwright.config.ts
 *   SHOT_DIR=docs/screenshots/after  pnpm exec playwright test -c docs/design/capture/playwright.config.ts
 */

export const BASE_URL = 'http://localhost:3300';
export const CAPTURE_DB = 'data/polish.db';

// Fresh DB every run: the first teacher page then shows the first-run setup screen.
if (process.env.TEST_WORKER_INDEX === undefined) {
  for (const suffix of ['', '-wal', '-shm']) rmSync(`${CAPTURE_DB}${suffix}`, { force: true });
}

export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'pnpm start',
    url: `${BASE_URL}/api/auth/me`,
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: 'pipe',
    env: { PORT: '3300', DB_PATH: `./${CAPTURE_DB}` },
  },
});
