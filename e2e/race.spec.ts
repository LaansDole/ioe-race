import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { QuizInput, ResultRow } from '../packages/shared/src/types';
import { formatTime } from '../packages/client/src/ui/format';
import {
  answerCurrent,
  buildQuizCsv,
  captureSocketTraffic,
  exportQuiz,
  hostQuiz,
  importQuizViaApi,
  joinStudent,
  newContext,
  openProjector,
  setupOrLogin,
  type Student,
} from './helpers';

const BARRIERS = 5;
const CSV_HEADER = 'rank,number,nickname,barrier,penalties,points,finish_ms,total_time_ms';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

let teacher: Page;
let screen: Page;
let key: QuizInput;
let fillAnswers: string[];
let session: { sessionId: string; pin: string };
const students: Student[] = [];
const traffic: (() => Promise<string[]>)[] = [];

/** Pixels by which a track car (glyph, plate or name) runs past the track's right edge, once it has parked. */
async function pastTrackEdge(screen: Page, number: string): Promise<number> {
  return screen.getByTestId(`screen-car-${number}`).evaluate(async (car) => {
    await Promise.all(car.getAnimations().map((a) => a.finished));
    const edge = car.parentElement!.getBoundingClientRect().right;
    return Math.max(...[...car.querySelectorAll('*')].map((el) => el.getBoundingClientRect().right)) - edge;
  });
}

test.beforeAll(async ({ browser }) => {
  teacher = await (await newContext(browser)).newPage();
  await setupOrLogin(teacher);
  const fixture = buildQuizCsv(BARRIERS, 1);
  fillAnswers = fixture.fillAnswers;
  const quiz = await importQuizViaApi(teacher, fixture.csv, 'Đua thử E2E');
  key = await exportQuiz(teacher, quiz.id);
  session = await hostQuiz(teacher, quiz.id);
  screen = await openProjector(browser, session.sessionId);
});

test.afterAll(async () => {
  for (const s of students) await s.context.close();
  await screen?.context().close();
  await teacher?.context().close();
});

test('three students race to the podium', async ({ browser }) => {
  for (const nickname of ['An', 'Bình', 'Chi']) {
    students.push(
      await joinStudent(browser, session.pin, nickname, (page) => traffic.push(captureSocketTraffic(page))),
    );
  }
  const [an, binh, chi] = students.map((s) => s.page);
  await expect(screen.getByTestId('screen-lobby-car-03')).toBeVisible();
  await expect(teacher.getByTestId('host-player-03')).toBeVisible();

  await teacher.getByTestId('host-start').click();
  await expect(screen.getByTestId('screen-race')).toBeVisible();

  // Bình misses barrier 0 once: penalty tag, same barrier, backup question next.
  await expect(binh.getByTestId('play-question')).toBeVisible();
  await answerCurrent(binh, key, { correct: false });
  await expect(binh.getByTestId('play-penalty-tag')).toBeVisible();
  await expect(binh.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', '0');
  await expect(teacher.getByTestId('host-player-02')).toHaveAttribute('data-barrier', '0');

  // Round-robin so nobody sits on a question long enough for its timer to expire.
  for (let b = 0; b < BARRIERS; b++) {
    const last = b === BARRIERS - 1;
    for (const page of [an, chi]) await answerCurrent(page, key, { correct: true });
    if (last) {
      // Checked before Bình's last answer: once everyone has finished, the race ends and phones leave this screen.
      await expect(an.getByTestId('play-finished')).toBeVisible();
      await expect(an.getByTestId('play-finished-rank')).toContainText('1');
      // An's car is parked on the chequer while Bình is still driving: all of it stays on the track.
      await expect(screen.getByTestId('screen-car-01')).toHaveAttribute('data-barrier', String(BARRIERS));
      for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
        await screen.setViewportSize(viewport);
        expect(await pastTrackEdge(screen, '01'), `car 01 at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(0);
      }
    }
    await answerCurrent(binh, key, { correct: true });
    if (!last) await expect(an.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', String(b + 1));
  }

  // Everyone finished, so the race ends by itself.
  await expect(screen.getByTestId('screen-podium')).toBeVisible();
  await expect(screen.getByTestId('screen-podium-1')).toHaveAttribute('data-number', '01');
  await expect(screen.getByTestId('screen-podium-2')).toHaveAttribute('data-number', '03');
  await expect(screen.getByTestId('screen-podium-3')).toHaveAttribute('data-number', '02');

  await expect(teacher.getByTestId('host-status')).toHaveAttribute('data-status', 'ended');
  await expect(teacher.getByTestId('results-table')).toBeVisible();
  await expect(teacher.getByTestId('results-row-1')).toContainText('An');
  await expect(teacher.getByTestId('results-row-2')).toContainText('Chi');
  await expect(teacher.getByTestId('results-row-3')).toContainText('Bình');

  for (const page of [an, binh, chi]) await expect(page.getByTestId('play-final')).toBeVisible();
  await expect(binh.getByTestId('play-final-rank')).toContainText('3');
});

test('no WebSocket frame received by a student contains an answer', async () => {
  const frames = (await Promise.all(traffic.map((settle) => settle()))).flat();
  expect(frames.some((f) => f.includes('"question"'))).toBe(true);
  expect(fillAnswers.length).toBeGreaterThan(0);

  const leaks = frames.filter((frame) => {
    const lower = frame.toLowerCase();
    return (
      fillAnswers.some((a) => lower.includes(a.toLowerCase())) ||
      /"answer"\s*:/.test(frame) ||
      frame.includes('"accepted"') ||
      frame.includes('"orders"')
    );
  });
  expect(leaks).toEqual([]);
});

test('downloaded CSV matches the results table', async () => {
  const [download] = await Promise.all([
    teacher.waitForEvent('download'),
    teacher.getByTestId('results-csv').click(),
  ]);
  expect(download.suggestedFilename()).toBe(`ve-dich-${session.pin}.csv`);
  const raw = await readFile(await download.path(), 'utf8');
  expect(raw.charCodeAt(0)).toBe(0xfeff);
  const lines = raw.slice(1).split('\r\n').filter((line) => line !== '');
  expect(lines[0]).toBe(CSV_HEADER);
  const rows = lines.slice(1).map((line) => line.split(','));
  expect(rows).toHaveLength(3);

  // Same rows as the server's results (computed from the attempt log).
  const api = (await (await teacher.request.get(`/api/sessions/${session.sessionId}/results`)).json()) as ResultRow[];
  expect(rows).toEqual(
    api.map((r) => [
      String(r.rank),
      r.number,
      r.nickname,
      String(r.barrier),
      String(r.penalties),
      String(r.points),
      r.finishMs === null ? '' : String(r.finishMs),
      r.totalTimeMs === null ? '' : String(r.totalTimeMs),
    ]),
  );

  // Same rows as the table on screen.
  for (const [rank, number, nickname, barrier, penalties, points, finishMs, totalMs] of rows) {
    expect(barrier).toBe(String(BARRIERS));
    expect(finishMs).not.toBe('');
    expect(Number(totalMs)).toBe(Number(finishMs) + Number(penalties) * 5000);
    const row = teacher.getByTestId(`results-row-${rank}`);
    await expect(row).toContainText(number);
    await expect(row).toContainText(nickname);
    await expect(row).toContainText(points);
    await expect(row).toContainText(formatTime(Number(totalMs)));
  }
  await expect(teacher.getByTestId(`results-row-${rows.length + 1}`)).toHaveCount(0);
  expect(rows.map((r) => [r[2], r[4], r[5]])).toEqual([
    ['An', '0', '500'],
    ['Chi', '0', '500'],
    ['Bình', '1', '490'],
  ]);
});
