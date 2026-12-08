import { expect, test } from '@playwright/test';
import { setupOrLogin } from './helpers';

test('the server serves the SPA and the teacher can sign in', async ({ page }) => {
  await page.goto('/play');
  await expect(page.getByTestId('join-pin')).toBeVisible();
  await setupOrLogin(page);
  await expect(page.getByTestId('nav-quizzes')).toBeVisible();
});
