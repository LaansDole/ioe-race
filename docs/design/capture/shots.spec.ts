import { mkdirSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { runBots } from '../../../packages/server/scripts/bots';
import type { QuizInput } from '../../../packages/shared/src/types';
import {
  answerCurrent,
  buildQuizCsv,
  exportQuiz,
  hostQuiz,
  importQuizViaApi,
  setupOrLogin,
  TEACHER,
} from '../../../e2e/helpers';
import { BASE_URL } from './playwright.config';

/**
 * Captures every surface/state/width from the polish brief into SHOT_DIR
 * (docs/screenshots/before or .../after). Chromium, port 3300, throwaway DB.
 */

const SHOT_DIR = process.env.SHOT_DIR ?? 'docs/screenshots/before';
const PHONE = { width: 360, height: 740 } as const;
const PHONE_L = { width: 390, height: 844 } as const;
const PROJ = { width: 1280, height: 720 } as const;
const PROJ_L = { width: 1920, height: 1080 } as const;
const LAP = { width: 1280, height: 800 } as const;
const LAP_L = { width: 1440, height: 900 } as const;

async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, fullPage });
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => mkdirSync(SHOT_DIR, { recursive: true }));

test('teacher account, quizzes and authoring surfaces', async ({ browser }) => {
  // First-run setup screen on a fresh DB, at both laptop widths.
  const setup8 = await browser.newContext({ viewport: LAP, baseURL: BASE_URL });
  const p8 = await setup8.newPage();
  await p8.goto('/teacher/login');
  await expect(p8.getByTestId('setup-name')).toBeVisible();
  await shot(p8, 'teacher-setup-1280x800');

  const setup9 = await browser.newContext({ viewport: LAP_L, baseURL: BASE_URL });
  const p9 = await setup9.newPage();
  await p9.goto('/teacher/login');
  await expect(p9.getByTestId('setup-name')).toBeVisible();
  await shot(p9, 'teacher-setup-1440x900');
  await setup9.close();

  await p8.getByTestId('setup-name').fill(TEACHER.name);
  await p8.getByTestId('setup-password').fill(TEACHER.password);
  await p8.getByTestId('setup-submit').click();
  await expect(p8.getByTestId('nav-quizzes')).toBeVisible();

  // Three quizzes so the list reads like a used console.
  const quizP = await importQuizViaApi(p8, buildQuizCsv(10, 1).csv, 'Unit 3 – Từ vựng');
  await importQuizViaApi(p8, buildQuizCsv(30, 1).csv, 'Ôn tập cuối kỳ');
  await p8.request.post(`/api/quizzes/${quizP.id}/duplicate`);

  // The login screen (account now exists), at both widths, on a second context.
  const login9 = await browser.newContext({ viewport: LAP_L, baseURL: BASE_URL });
  const l9 = await login9.newPage();
  await l9.goto('/teacher/login');
  await expect(l9.getByTestId('login-password')).toBeVisible();
  await shot(l9, 'teacher-login-1440x900');
  await setupOrLogin(l9);
  await l9.goto('/teacher');
  await shot(l9, 'teacher-quizlist-1440x900');
  await l9.goto('/teacher/import');
  await expect(l9.getByTestId('import-text')).toBeVisible();
  await shot(l9, 'teacher-import-1440x900');
  await l9.goto(`/teacher/quiz/${quizP.id}`);
  await expect(l9.getByTestId('barrier-9')).toBeVisible();
  await shot(l9, 'teacher-editor-1440x900', true);
  await login9.close();

  await p8.goto('/teacher');
  await shot(p8, 'teacher-quizlist-1280x800');
  await p8.goto('/teacher/import');
  await expect(p8.getByTestId('import-text')).toBeVisible();
  await shot(p8, 'teacher-import-1280x800');
  await p8.goto(`/teacher/quiz/${quizP.id}`);
  await expect(p8.getByTestId('barrier-9')).toBeVisible();
  await shot(p8, 'teacher-editor-1280x800', true);
  await p8.goto('/teacher');
});

/** Each test stands alone (fresh teacher page, own quiz) so any one can be re-run with --grep. */

test('projector lobby with 5 players, teacher session lobby', async ({ browser }) => {
  const teacher = await (await browser.newContext({ viewport: LAP, baseURL: BASE_URL })).newPage();
  await setupOrLogin(teacher);
  const quiz = await importQuizViaApi(teacher, buildQuizCsv(10, 1).csv, 'Unit 3 – Từ vựng');
  const keyP = await exportQuiz(teacher, quiz.id);

  const session = await hostQuiz(teacher, quiz.id);
  const s7 = await openProjector(browser, session.sessionId, PROJ);
  const s10 = await openProjector(browser, session.sessionId, PROJ_L);
  runBots({ url: BASE_URL, pin: session.pin, count: 5, seed: 11, accuracy: 0.8 }).catch(() => undefined);
  await expect(s10.getByTestId('screen-lobby-car-05')).toBeVisible({ timeout: 20_000 });
  await shot(s7, 'screen-lobby-5players-1280x720');
  await shot(s10, 'screen-lobby-5players-1920x1080');

  await teacher.goto(`/teacher/session/${session.sessionId}`);
  await expect(teacher.getByTestId('host-player-count')).toContainText('5');
  await shot(teacher, 'teacher-session-lobby-1280x800');
  const t9 = await (await browser.newContext({ viewport: LAP_L, baseURL: BASE_URL })).newPage();
  await setupOrLogin(t9);
  await t9.goto(`/teacher/session/${session.sessionId}`);
  await shot(t9, 'teacher-session-lobby-1440x900');
  await t9.context().close();
  // The lobby-only session is simply left open; its DB is thrown away with the run.
  await s7.context().close();
  await s10.context().close();
});

test('race A: phone states, 12-car race, podium, teacher results', async ({ browser }) => {
  // 11 bots at 35 % accuracy took ~4 min in the first run; keep headroom under the timeout.
  test.setTimeout(360_000);
  const teacher = await (await browser.newContext({ viewport: LAP, baseURL: BASE_URL })).newPage();
  await setupOrLogin(teacher);
  const quizP = await importQuizViaApi(teacher, buildQuizCsv(10, 1).csv, 'Unit 3 – Từ vựng');
  const keyP = await exportQuiz(teacher, quizP.id);
  const session = await hostQuiz(teacher, quizP.id);
  const s7 = await openProjector(browser, session.sessionId, PROJ);
  const s10 = await openProjector(browser, session.sessionId, PROJ_L);

  // One real phone, joined at 390 then shown at both phone widths.
  const phone = await (await browser.newContext({ viewport: PHONE_L, baseURL: BASE_URL, hasTouch: true })).newPage();
  await phone.goto('/play');
  await expect(phone.getByTestId('join-pin')).toBeVisible();
  await shot(phone, 'play-join-390x844');
  await phone.setViewportSize(PHONE);
  await shot(phone, 'play-join-360x740');
  await phone.getByTestId('join-pin').fill(session.pin);
  await phone.getByTestId('join-nickname').fill('Minh Anh');
  await phone.getByTestId('join-submit').click();
  await expect(phone.getByTestId('play-waiting')).toBeVisible();
  await shot(phone, 'play-waiting-360x740');
  await phone.setViewportSize(PHONE_L);
  await shot(phone, 'play-waiting-390x844');

  // 11 moderately slow bots -> 12 cars, spread for the mid-race projector shot,
  // still finishing well inside the timeout.
  const bots = runBots({
    url: BASE_URL,
    pin: session.pin,
    count: 11,
    key: keyP,
    seed: 3,
    accuracy: 0.5,
    minDelayMs: 2_000,
    maxDelayMs: 6_000,
  });
  await expect(s10.getByTestId('screen-lobby-car-12')).toBeVisible({ timeout: 20_000 });

  await teacher.getByTestId('host-start').click();
  await expect(s7.getByTestId('screen-countdown')).toBeVisible();
  await shot(s7, 'screen-countdown-1280x720');
  await shot(s10, 'screen-countdown-1920x1080');

  // Each of the four question types, at both phone widths, answered correctly.
  await expect(phone.getByTestId('play-question')).toHaveAttribute('data-type', 'mc');
  await shot(phone, 'play-question-mc-390x844');
  await phone.setViewportSize(PHONE);
  await shot(phone, 'play-question-mc-360x740');
  await answerCurrent(phone, keyP, { correct: true });

  await expect(phone.getByTestId('play-question')).toHaveAttribute('data-type', 'tf');
  await shot(phone, 'play-question-tf-360x740');
  await phone.setViewportSize(PHONE_L);
  await shot(phone, 'play-question-tf-390x844');
  await answerCurrent(phone, keyP, { correct: true });

  await expect(phone.getByTestId('play-question')).toHaveAttribute('data-type', 'fill');
  await shot(phone, 'play-question-fill-360x740');
  await phone.setViewportSize(PHONE_L);
  await shot(phone, 'play-question-fill-390x844');
  await answerCurrent(phone, keyP, { correct: true });

  await expect(phone.getByTestId('play-question')).toHaveAttribute('data-type', 'order');
  await shot(phone, 'play-question-order-360x740');
  await phone.setViewportSize(PHONE_L);
  await shot(phone, 'play-question-order-390x844');
  await answerCurrent(phone, keyP, { correct: true });

  // The mid-race projector and the teacher live grid while cars are still spread.
  await shot(s7, 'screen-race-12cars-1280x720');
  await shot(s10, 'screen-race-12cars-1920x1080');
  await teacher.goto(`/teacher/session/${session.sessionId}`);
  await expect(teacher.getByTestId('host-pause')).toBeVisible();
  await shot(teacher, 'teacher-session-live-1280x800');
  const t9 = await (await browser.newContext({ viewport: LAP_L, baseURL: BASE_URL })).newPage();
  await setupOrLogin(t9);
  await t9.goto(`/teacher/session/${session.sessionId}`);
  await shot(t9, 'teacher-session-live-1440x900');

  // A wrong answer: penalty tag and one-line feedback, no flash.
  await answerCurrent(phone, keyP, { correct: false });
  await expect(phone.getByTestId('play-penalty-tag')).toBeVisible();
  await expect(phone.getByTestId('play-feedback')).toHaveAttribute('data-correct', 'false');
  await shot(phone, 'play-wrong-feedback-390x844');
  await phone.setViewportSize(PHONE);
  await shot(phone, 'play-wrong-feedback-360x740');

  // Drive on to the finish.
  for (let b = 4; b < 10; b++) await answerCurrent(phone, keyP, { correct: true });
  await expect(phone.getByTestId('play-finished')).toBeVisible();
  await shot(phone, 'play-finished-390x844');
  await phone.setViewportSize(PHONE);
  await shot(phone, 'play-finished-360x740');

  // Everyone through: the race ends on its own and the podium rises.
  const report = await bots;
  expect(report.errors.filter((e) => !e.includes('not_running'))).toEqual([]);
  await expect(s7.getByTestId('screen-podium')).toBeVisible({ timeout: 30_000 });
  await shot(s7, 'screen-podium-1280x720');
  await shot(s10, 'screen-podium-1920x1080');

  await expect(teacher.getByTestId('results-table')).toBeVisible();
  await shot(teacher, 'teacher-session-results-1280x800');
  await t9.goto(`/teacher/session/${session.sessionId}`);
  await expect(t9.getByTestId('results-table')).toBeVisible();
  await shot(t9, 'teacher-session-results-1440x900');
  await t9.context().close();
  await phone.context().close();
  await s7.context().close();
  await s10.context().close();
});

test('race B: 40 cars on the projector', async ({ browser }) => {
  const teacher = await (await browser.newContext({ viewport: LAP, baseURL: BASE_URL })).newPage();
  await setupOrLogin(teacher);
  const quizQ = await importQuizViaApi(teacher, buildQuizCsv(30, 1).csv, 'Ôn tập cuối kỳ');
  const keyQ = await exportQuiz(teacher, quizQ.id);
  const session = await hostQuiz(teacher, quizQ.id);
  const s7 = await openProjector(browser, session.sessionId, PROJ);
  const s10 = await openProjector(browser, session.sessionId, PROJ_L);

  const bots = runBots({
    url: BASE_URL,
    pin: session.pin,
    count: 40,
    key: keyQ,
    seed: 7,
    accuracy: 0.5,
    minDelayMs: 2_500,
    maxDelayMs: 8_000,
  });
  await expect(s10.getByTestId('screen-lobby-car-40')).toBeVisible({ timeout: 30_000 });
  await shot(s7, 'screen-lobby-40players-1280x720');
  await shot(s10, 'screen-lobby-40players-1920x1080');

  await teacher.goto(`/teacher/session/${session.sessionId}`);
  await teacher.getByTestId('host-start').click();
  await expect(s10.getByTestId('screen-race')).toBeVisible();
  await expect(s10.getByTestId('screen-car-40')).toBeVisible();
  // Let the field spread across the 30 barriers before the mid-race shot.
  await s10.waitForTimeout(35_000);
  await shot(s7, 'screen-race-40cars-1280x720');
  await shot(s10, 'screen-race-40cars-1920x1080');

  await teacher.getByTestId('host-end').click();
  await teacher.getByTestId('confirm-ok').click();
  const report = await bots;
  expect(report.joined).toBe(40);
  expect(report.errors.filter((e) => !e.includes('not_running'))).toEqual([]);
  await s7.context().close();
  await s10.context().close();
});

/** Projector page in its own context at an exact 16:9 viewport, no teacher cookie. */
async function openProjector(browser: Browser, sessionId: string, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ viewport, baseURL: BASE_URL });
  const page = await context.newPage();
  await page.goto(`/screen/${sessionId}`);
  await expect(page.getByTestId('screen-lobby')).toBeVisible();
  return page;
}
