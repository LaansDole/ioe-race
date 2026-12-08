import { describe, expect, it } from 'vitest';
import { createTestApp, seedQuiz } from './testApp';

describe('createTestApp', () => {
  it('listens on a real port with a logged-in teacher, and seedQuiz stores a fixture quiz', async () => {
    const t = await createTestApp();
    try {
      expect(t.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(t.cookie).toMatch(/^sid=[0-9a-f]{64}$/);
      const me = await fetch(`${t.url}/api/auth/me`, { headers: { cookie: t.cookie } });
      expect(await me.json()).toEqual({ setupRequired: false, authenticated: true, name: 'Cô Lan' });
      expect(t.app.deps.config).toMatchObject({ countdownMs: 30, tickMs: 20, dbPath: ':memory:' });

      const quiz = seedQuiz(t.app, 6, 2, { penaltyS: 7 });
      expect(quiz.questions).toHaveLength(18);
      expect(quiz.settings.penaltyS).toBe(7);
      expect(t.app.deps.quizzes.get(quiz.id)).toEqual(quiz);
    } finally {
      await t.close();
    }
  });
});
