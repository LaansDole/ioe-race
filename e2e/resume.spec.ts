import { expect, test } from '@playwright/test';
import {
  answerCurrent,
  buildQuizCsv,
  exportQuiz,
  hostQuiz,
  importQuizViaApi,
  joinStudent,
  setupOrLogin,
} from './helpers';

test('student who reloads mid-race resumes at the same barrier', async ({ page, browser }) => {
  await setupOrLogin(page);
  const quiz = await importQuizViaApi(page, buildQuizCsv(5, 1).csv, 'Thử tải lại trang');
  const key = await exportQuiz(page, quiz.id);
  const { pin } = await hostQuiz(page, quiz.id);

  const student = await joinStudent(browser, pin, 'Dũng');
  const phone = student.page;
  await page.getByTestId('host-start').click();

  await answerCurrent(phone, key, { correct: true });
  const second = await answerCurrent(phone, key, { correct: true });
  await expect(phone.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', '2');
  await expect(phone.getByTestId('play-question')).not.toHaveAttribute('data-question-id', second);
  const counter = await phone.getByTestId('play-barrier-counter').innerText();
  expect(await phone.evaluate(() => localStorage.getItem('vedich.player'))).toContain(pin);

  await phone.reload();

  // A fresh page load asks first (a shared phone may hold the previous student): continue as Dũng.
  await expect(phone.getByTestId('play-resume')).toContainText('Dũng');
  await phone.getByTestId('play-resume-continue').click();

  await expect(phone.getByTestId('play-question')).toBeVisible();
  await expect(phone.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', '2');
  await expect(phone.getByTestId('play-barrier-counter')).toHaveText(counter, { useInnerText: true });
  await expect(phone.getByTestId('play-race-clock')).toBeVisible();
  await expect(page.getByTestId('host-player-01')).toHaveAttribute('data-barrier', '2');
  await expect(page.getByTestId('host-player-01')).toHaveAttribute('data-connected', 'true');

  // The resumed phone can keep racing.
  await answerCurrent(phone, key, { correct: true });
  await expect(phone.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', '3');
  await student.context.close();
});
