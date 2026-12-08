import { expect, test, type Page } from '@playwright/test';
import type { Question, Quiz } from '../packages/shared/src/types';
import { buildQuizCsv, setupOrLogin } from './helpers';

const TYPES = ['mc', 'tf', 'fill', 'order'] as const;
type QType = (typeof TYPES)[number];
const MC_OPTIONS = ['Huế', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ'];

async function authorQuestion(page: Page, k: string, type: QType, prompt: string, timerS: number): Promise<void> {
  await page.getByTestId(`q-${k}-type`).selectOption(type);
  await page.getByTestId(`q-${k}-prompt`).fill(prompt);
  await page.getByTestId(`q-${k}-timer`).fill(String(timerS));
  switch (type) {
    case 'mc':
      for (const [i, text] of MC_OPTIONS.entries()) {
        if ((await page.getByTestId(`q-${k}-opt-${i}`).count()) === 0) {
          await page.getByTestId(`q-${k}-opt-add`).click();
        }
        await page.getByTestId(`q-${k}-opt-${i}`).fill(text);
      }
      await page.getByTestId(`q-${k}-opt-1-correct`).click();
      break;
    case 'tf':
      await page.getByTestId(`q-${k}-tf-false`).click();
      break;
    case 'fill':
      await page.getByTestId(`q-${k}-accepted`).fill('goes\ngoing');
      break;
    case 'order':
      await page.getByTestId(`q-${k}-order`).fill('I love my school');
      break;
  }
}

function shape(q: Question): [number, string, number] {
  return [q.barrierIndex, q.type, q.timerS];
}

async function expectHostable(page: Page, quizId: string): Promise<void> {
  const res = await page.request.get(`/api/quizzes/${quizId}/validate`);
  expect(await res.json()).toEqual({ errors: [], warnings: [] });
}

test.describe('authoring (success criterion 1)', () => {
  test.beforeEach(async ({ page }) => {
    await setupOrLogin(page);
  });

  test('authors a 10-barrier quiz with timers and backups in the editor', async ({ page }) => {
    const started = Date.now();
    await page.getByTestId('quiz-new-title').fill('Ôn tập Unit 5');
    await page.getByTestId('quiz-new-submit').click();
    await page.waitForURL(/\/teacher\/quiz\/[^/?#]+$/);
    const quizId = new URL(page.url()).pathname.split('/').pop()!;

    await page.getByTestId('editor-race-limit').fill('8');
    await page.getByTestId('editor-penalty').fill('10');

    for (let b = 0; b < 10; b++) {
      await page.getByTestId('editor-add-barrier').click();
      await expect(page.getByTestId(`barrier-${b}`)).toBeVisible();
      await authorQuestion(page, `${b}-p`, TYPES[b % 4], `Rào ${b + 1}: câu chính`, 20 + b);

      const addBackup = page.getByTestId(`barrier-${b}-add-backup`);
      if (!(await addBackup.isVisible())) await page.getByTestId(`barrier-${b}-backups-toggle`).click();
      await addBackup.click();
      await authorQuestion(page, `${b}-b0`, TYPES[(b + 1) % 4], `Rào ${b + 1}: câu dự phòng`, 45);
    }

    await page.getByTestId('editor-save').click();
    await expect(page.getByTestId('editor-save-status')).toHaveAttribute('data-state', 'saved');
    test.info().annotations.push({ type: 'authoring-ms', description: String(Date.now() - started) });

    const quiz = (await (await page.request.get(`/api/quizzes/${quizId}`)).json()) as Quiz;
    const byBarrier = (a: Question, b: Question) => a.barrierIndex - b.barrierIndex;
    const primaries = quiz.questions.filter((q) => !q.isBackup).sort(byBarrier);
    const backups = quiz.questions.filter((q) => q.isBackup).sort(byBarrier);
    expect(quiz.settings).toMatchObject({ raceLimitS: 480, penaltyS: 10 });
    expect(primaries.map(shape)).toEqual(Array.from({ length: 10 }, (_, b) => [b, TYPES[b % 4], 20 + b]));
    expect(backups.map(shape)).toEqual(Array.from({ length: 10 }, (_, b) => [b, TYPES[(b + 1) % 4], 45]));

    const mc = primaries[0];
    expect(mc.options.map((o) => o.text)).toEqual(MC_OPTIONS);
    expect(mc.answer).toEqual({ type: 'mc', optionId: mc.options[1].id });
    expect(primaries[1].answer).toEqual({ type: 'tf', value: false });
    expect(primaries[2].answer).toEqual({ type: 'fill', accepted: ['goes', 'going'] });
    expect(primaries[3].answer).toEqual({ type: 'order', orders: [['I', 'love', 'my', 'school']] });
    await expectHostable(page, quizId);

    await page.reload();
    // Backups load collapsed (C4 editor contract); open barrier 9 to see its backup.
    await page.getByTestId('barrier-9-backups-toggle').click();
    await expect(page.getByTestId('q-9-b0-prompt')).toHaveValue('Rào 10: câu dự phòng');
    await page.getByTestId('editor-host').click();
    await page.waitForURL(/\/teacher\/session\/[^/?#]+$/);
    await expect(page.getByTestId('host-pin')).toHaveText(/\d/);
  });

  test('imports a 10-barrier quiz from pasted CSV', async ({ page }) => {
    const started = Date.now();
    const { csv } = buildQuizCsv(10, 1);
    await page.getByTestId('quiz-import-link').click();
    await expect(page).toHaveURL(/\/teacher\/import$/);
    await page.getByTestId('import-format-csv').click();
    await page.getByTestId('import-title').fill('Nhập CSV 10 rào');

    // Data row 3 (the primary of barrier 2) gets an unknown type first.
    const rows = csv.split('\n');
    rows[3] = rows[3].replace(/^\w+,/, 'xyz,');
    await page.getByTestId('import-text').fill(rows.join('\n'));
    await page.getByTestId('import-submit').click();
    await expect(page.getByTestId('import-errors')).toBeVisible();
    await expect(page.getByTestId('import-error-3')).toBeVisible();

    await page.getByTestId('import-text').fill(csv);
    await page.getByTestId('import-submit').click();
    await page.waitForURL(/\/teacher\/quiz\/[^/?#]+$/);
    const quizId = new URL(page.url()).pathname.split('/').pop()!;
    test.info().annotations.push({ type: 'import-ms', description: String(Date.now() - started) });

    await expect(page.getByTestId('editor-title')).toHaveValue('Nhập CSV 10 rào');
    await expect(page.getByTestId('barrier-9')).toBeVisible();
    await expect(page.getByTestId('barrier-10')).toHaveCount(0);

    const quiz = (await (await page.request.get(`/api/quizzes/${quizId}`)).json()) as Quiz;
    expect(quiz.questions.filter((q) => !q.isBackup)).toHaveLength(10);
    expect(quiz.questions.filter((q) => q.isBackup)).toHaveLength(10);
    expect(quiz.questions.map((q) => q.timerS)).toEqual(
      Array.from({ length: 20 }, (_, i) => 20 + ((i + 1) % 5) * 5),
    );
    await expectHostable(page, quizId);
  });
});
