import {
  expect,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import { fileURLToPath } from 'node:url';
import type { QuizInput } from '../packages/shared/src/types';

export const BASE_URL = 'http://localhost:3100';
/** Absolute, next to the repository's own data/: the same file whatever directory Playwright is run from. */
export const E2E_DB = fileURLToPath(new URL('../data/e2e.db', import.meta.url));
export const TEACHER = { name: 'Cô Lan', password: 'secret12' } as const;

/** The server rejects answers closer than 500 ms apart; keep a margin. */
const MIN_ANSWER_GAP_MS = 600;
const QUESTION_TYPES = ['mc', 'tf', 'fill', 'order'] as const;

export function newContext(browser: Browser, options: BrowserContextOptions = {}): Promise<BrowserContext> {
  return browser.newContext({ baseURL: BASE_URL, ...options });
}

/** First run: creates the teacher account. Later runs: logs in. Ends on the quiz list. */
export async function setupOrLogin(page: Page): Promise<void> {
  const res = await page.request.get('/api/auth/me');
  const me = (await res.json()) as { setupRequired: boolean; authenticated: boolean };
  if (!me.authenticated) {
    await page.goto('/teacher/login');
    if (me.setupRequired) {
      await page.getByTestId('setup-name').fill(TEACHER.name);
      await page.getByTestId('setup-password').fill(TEACHER.password);
      await page.getByTestId('setup-submit').click();
    } else {
      await page.getByTestId('login-password').fill(TEACHER.password);
      await page.getByTestId('login-submit').click();
    }
    await expect(page.getByTestId('nav-quizzes')).toBeVisible();
  }
  await page.goto('/teacher');
  await expect(page.getByTestId('nav-quizzes')).toBeVisible();
}

/** Imports a CSV quiz with the page's teacher cookies (page.request shares the context's cookie jar). */
export async function importQuizViaApi(page: Page, csv: string, title: string): Promise<{ id: string; title: string }> {
  const res = await page.request.post('/api/quizzes/import', { data: { format: 'csv', text: csv, title } });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()) as { id: string; title: string };
}

/** The answer key, exactly as the teacher's JSON export carries it. */
export async function exportQuiz(page: Page, quizId: string): Promise<QuizInput> {
  const res = await page.request.get(`/api/quizzes/${quizId}/export`);
  expect(res.status()).toBe(200);
  return (await res.json()) as QuizInput;
}

export interface QuizCsv {
  csv: string;
  /** Every accepted fill answer in the quiz; none of them may ever reach a student. */
  fillAnswers: string[];
}

/**
 * A quiz in the header's bulk import format. Barrier b's primary has type
 * mc/tf/fill/order rotating from b; backup j of barrier b has the type at b + j.
 * Row n (1-based over all data rows) has prompt "Câu n: ..." (unique, so a phone's
 * prompt finds its key) and timer 20 + (n % 5) * 5 seconds. No field contains a comma.
 */
export function buildQuizCsv(barriers: number, backupsPerBarrier = 1): QuizCsv {
  const lines = ['type,prompt,options,answer,timer,backup'];
  const fillAnswers: string[] = [];
  let n = 0;
  for (let b = 0; b < barriers; b++) {
    for (let j = 0; j <= backupsPerBarrier; j++) {
      n += 1;
      const timer = 20 + (n % 5) * 5;
      const backup = j === 0 ? '' : 'x';
      switch (QUESTION_TYPES[(b + j) % 4]) {
        case 'mc':
          lines.push(`mc,Câu ${n}: Thủ đô của Việt Nam là gì?,Huế|Hà Nội|Đà Nẵng|Cần Thơ,2,${timer},${backup}`);
          break;
        case 'tf':
          lines.push(`tf,Câu ${n}: The sun rises in the east.,,đúng,${timer},${backup}`);
          break;
        case 'fill': {
          const accepted = [`dapan${n}zx`, `dapan${n}zy`];
          fillAnswers.push(...accepted);
          lines.push(`fill,Câu ${n}: Nhập mã số ${n}.,,${accepted.join('|')},${timer},${backup}`);
          break;
        }
        case 'order':
          lines.push(`order,Câu ${n}: Sắp xếp thành câu đúng.,,I|love|my|school,${timer},${backup}`);
          break;
      }
    }
  }
  return { csv: lines.join('\n'), fillAnswers };
}

/** Hosts from the quiz list; returns the new session id (from the URL) and its PIN. */
export async function hostQuiz(page: Page, quizId: string): Promise<{ sessionId: string; pin: string }> {
  await page.goto('/teacher');
  await page.getByTestId(`quiz-host-${quizId}`).click();
  await page.waitForURL(/\/teacher\/session\/[^/?#]+$/);
  const sessionId = new URL(page.url()).pathname.split('/').pop()!;
  // FixedDigits renders the value twice: once for screen readers, once as fixed-width cells.
  const digits = (await page.getByTestId('host-pin').innerText()).replace(/\D/g, '');
  expect(digits).toMatch(/^(\d{6})\1?$/);
  const pin = digits.slice(0, 6);
  return { sessionId, pin };
}

/** The projector, in its own 1920x1080 context with no teacher cookie. */
export async function openProjector(browser: Browser, sessionId: string): Promise<Page> {
  const context = await newContext(browser, { viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.goto(`/screen/${sessionId}`);
  await expect(page.getByTestId('screen-lobby')).toBeVisible();
  return page;
}

export interface Student {
  context: BrowserContext;
  page: Page;
  nickname: string;
}

/** A phone-sized context that joins with PIN and nickname. `setup` runs before the first navigation. */
export async function joinStudent(
  browser: Browser,
  pin: string,
  nickname: string,
  setup?: (page: Page) => void,
): Promise<Student> {
  const context = await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  setup?.(page);
  await page.goto(`/play?pin=${pin}`);
  await page.getByTestId('join-pin').fill(pin);
  await page.getByTestId('join-nickname').fill(nickname);
  await page.getByTestId('join-submit').click();
  await expect(page.getByTestId('play-waiting')).toBeVisible();
  return { context, page, nickname };
}

/**
 * Records every Socket.IO payload the page receives: WebSocket frames and, for the
 * moments before the transport upgrade, HTTP long-polling response bodies.
 * Call before the page's first navigation. The returned function settles pending reads.
 */
export function captureSocketTraffic(page: Page): () => Promise<string[]> {
  const frames: string[] = [];
  const pending: Promise<unknown>[] = [];
  page.on('websocket', (ws) => {
    ws.on('framereceived', ({ payload }) => {
      frames.push(typeof payload === 'string' ? payload : payload.toString('utf8'));
    });
  });
  page.on('response', (response) => {
    if (response.url().includes('/socket.io/') && response.request().method() === 'GET') {
      pending.push(response.text().then((body) => frames.push(body), () => undefined));
    }
  });
  return async () => {
    await Promise.all(pending);
    return frames;
  };
}

const lastAnswer = new WeakMap<Page, { questionId: string; at: number }>();

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Answers the question on screen, correctly or deliberately wrong, using the
 * exported answer key matched by prompt text. Waits first for the previous
 * question (if any) to be replaced and for the server's 500 ms answer gap.
 * Returns once the phone shows `play-feedback` with the expected verdict (or, after the
 * last barrier, `play-finished` or `play-final`), with the answered question id.
 */
export async function answerCurrent(page: Page, key: QuizInput, { correct }: { correct: boolean }): Promise<string> {
  const question = page.getByTestId('play-question');
  await expect(question).toBeVisible();
  const last = lastAnswer.get(page);
  if (last) {
    await expect(question).not.toHaveAttribute('data-question-id', last.questionId);
    const wait = last.at + MIN_ANSWER_GAP_MS - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
  }

  const questionId = (await question.getAttribute('data-question-id'))!;
  const type = await question.getAttribute('data-type');
  const prompt = (await page.getByTestId('play-prompt').innerText()).trim();
  const entry = key.questions.find((q) => q.prompt.trim() === prompt);
  if (!entry || entry.type !== type) throw new Error(`no ${type} answer key for prompt "${prompt}"`);

  const answer = entry.answer;
  switch (answer.type) {
    case 'mc': {
      const target = entry.options.find((o) => (o.id === answer.optionId) === correct)!.text;
      await page.locator('[data-testid^="mc-option-"]').filter({ hasText: target }).first().click();
      break;
    }
    case 'tf':
      await page.getByTestId(answer.value === correct ? 'tf-true' : 'tf-false').click();
      break;
    case 'fill':
      await page.getByTestId('fill-input').fill(correct ? answer.accepted[0] : 'sai-roi-khong-phai');
      break;
    case 'order': {
      const words = correct ? answer.orders[0] : [...answer.orders[0]].reverse();
      for (const word of words) {
        await page
          .locator('[data-testid^="order-chip-"]')
          .filter({ hasText: new RegExp(`^\\s*${escapeRegExp(word)}\\s*$`) })
          .first()
          .click();
      }
      break;
    }
  }
  await page.getByTestId('play-submit').click();
  lastAnswer.set(page, { questionId, at: Date.now() });
  // Feedback stays up for 2 s, so the previous answer's can still be showing. This answer's
  // verdict is the one on screen once the server has replaced the question (or the race is over).
  const feedback = page.getByTestId('play-feedback');
  const finished = page.getByTestId('play-finished').or(page.getByTestId('play-final'));
  await expect(async () => {
    if (await finished.isVisible()) return;
    await expect(question).not.toHaveAttribute('data-question-id', questionId, { timeout: 1 });
    await expect(feedback).toHaveAttribute('data-correct', String(correct), { timeout: 1 });
  }).toPass({ timeout: 10_000 });
  return questionId;
}
