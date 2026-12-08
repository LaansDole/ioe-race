import { expect, test } from '@playwright/test';
import { runBots, type BotReport } from '../packages/server/scripts/bots';
import {
  BASE_URL,
  buildQuizCsv,
  exportQuiz,
  hostQuiz,
  importQuizViaApi,
  openProjector,
  setupOrLogin,
} from './helpers';

const SAMPLE_MS = 8_000;

declare global {
  interface Window {
    __frameIntervals?: number[];
  }
}

test('projector stays smooth with 40 bots', async ({ page, playwright, browserName }) => {
  test.skip(
    process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY,
    'needs a display: the projector is a headed browser (on a headless Linux box run under xvfb-run)',
  );
  test.setTimeout(180_000);
  // The projector runs in a real window: headless browsers pace requestAnimationFrame at 15-30 Hz
  // here even on about:blank, so frame intervals measured there say nothing about the page.
  const projector = await playwright[browserName].launch({ headless: false });
  const stopBots = new AbortController();
  let bots: Promise<BotReport> | undefined;
  try {
    await setupOrLogin(page);
    const quiz = await importQuizViaApi(page, buildQuizCsv(10, 1).csv, 'Tải 40 xe');
    const key = await exportQuiz(page, quiz.id);
    const { sessionId, pin } = await hostQuiz(page, quiz.id);
    const screen = await openProjector(projector, sessionId);

    bots = runBots({ url: BASE_URL, pin, count: 40, key, seed: 7, accuracy: 0.8, signal: stopBots.signal });
    await expect(screen.getByTestId('screen-lobby-car-40')).toBeVisible({ timeout: 30_000 });
    await expect(screen.getByTestId('screen-player-count')).toContainText('40');

    await page.getByTestId('host-start').click();
    await expect(screen.getByTestId('screen-race')).toBeVisible();
    await expect(screen.getByTestId('screen-car-40')).toBeVisible();

    await screen.evaluate(() => {
      const intervals: number[] = [];
      window.__frameIntervals = intervals;
      let last = performance.now();
      const tick = (t: number) => {
        intervals.push(t - last);
        last = t;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await screen.waitForTimeout(SAMPLE_MS);
    const intervals = await screen.evaluate(() => window.__frameIntervals!.slice(1));

    expect(intervals.length).toBeGreaterThan(200);
    const sorted = [...intervals].sort((a, b) => a - b);
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
    test.info().annotations.push({ type: 'p95-frame-ms', description: p95.toFixed(1) });
    expect(p95).toBeLessThanOrEqual(34);
    await expect(screen.getByTestId('screen-car-40')).toBeVisible();

    const report = await bots;
    expect(report.errors).toEqual([]);
    expect(report.joined).toBe(40);
    expect(report.finished).toBe(40);
  } finally {
    // A failed expectation must not leave 40 sockets racing or a browser window open.
    stopBots.abort();
    await bots;
    await projector.close();
  }
});
