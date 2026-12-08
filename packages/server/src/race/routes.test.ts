import { afterEach, beforeEach, expect, it } from 'vitest';
import type { SessionInfo } from '@ioe-race/shared';
import { createTestApp, seedQuiz, type TestApp } from '../testing/testApp';

let ctx: TestApp;
beforeEach(async () => {
  ctx = await createTestApp();
});
afterEach(async () => {
  await ctx.close();
});

const post = (path: string, body: unknown, cookie: string | null = ctx.cookie) =>
  fetch(`${ctx.url}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
const get = (path: string) => fetch(`${ctx.url}${path}`, { headers: { cookie: ctx.cookie } });

it('POST /api/sessions needs a teacher, 404s an unknown quiz, refuses an invalid one and hosts a valid one', async () => {
  const quiz = seedQuiz(ctx.app, 5, 1);
  expect((await post('/api/sessions', { quizId: quiz.id }, null)).status).toBe(401);
  expect((await post('/api/sessions', { quizId: 42 })).status).toBe(400);
  const missing = await post('/api/sessions', { quizId: 'nope' });
  expect(missing.status).toBe(404);
  expect(await missing.json()).toEqual({ error: 'not_found' });
  const invalid = await post('/api/sessions', { quizId: seedQuiz(ctx.app, 3, 0).id });
  expect(invalid.status).toBe(409);
  const body = (await invalid.json()) as { error: string; issues: { code: string }[] };
  expect(body.error).toBe('quiz_invalid');
  expect(body.issues.map((i) => i.code)).toContain('too_few_barriers');
  const ok = await post('/api/sessions', { quizId: quiz.id });
  expect(ok.status).toBe(200);
  expect(await ok.json()).toEqual({ sessionId: expect.stringMatching(/^[0-9a-f]{16}$/), pin: expect.stringMatching(/^\d{6}$/) });
});

it('GET /api/sessions/:id returns SessionInfo with join URLs for the PIN, and 404 for an unknown id', async () => {
  const quiz = seedQuiz(ctx.app, 6, 1, { raceLimitS: 300, penaltyS: 10 });
  const { sessionId, pin } = (await (await post('/api/sessions', { quizId: quiz.id })).json()) as { sessionId: string; pin: string };
  const info = (await (await get(`/api/sessions/${sessionId}`)).json()) as SessionInfo;
  expect(info).toMatchObject({
    id: sessionId,
    pin,
    status: 'lobby',
    quizTitle: quiz.title,
    barrierCount: 6,
    raceLimitS: 300,
    penaltyS: 10,
    raceElapsedMs: 0,
  });
  expect(info.joinUrls.length).toBeGreaterThan(0);
  for (const url of info.joinUrls) expect(url).toMatch(new RegExp(`^http://[^/]+/play\\?pin=${pin}$`));
  expect((await get('/api/sessions/nope')).status).toBe(404);
  expect((await fetch(`${ctx.url}/api/sessions/${sessionId}`)).status).toBe(401);
});

it('results and results.csv: 404 for an unknown session, otherwise a CSV attachment named after the PIN', async () => {
  const quiz = seedQuiz(ctx.app, 5, 1);
  const { sessionId, pin } = (await (await post('/api/sessions', { quizId: quiz.id })).json()) as { sessionId: string; pin: string };
  expect((await get('/api/sessions/nope/results')).status).toBe(404);
  expect((await get('/api/sessions/nope/results.csv')).status).toBe(404);
  expect(await (await get(`/api/sessions/${sessionId}/results`)).json()).toEqual([]);
  const csv = await get(`/api/sessions/${sessionId}/results.csv`);
  expect(csv.headers.get('content-type')).toBe('text/csv; charset=utf-8');
  expect(csv.headers.get('content-disposition')).toBe(`attachment; filename="ve-dich-${pin}.csv"`);
  // Buffer keeps the BOM; Response.text() would strip it.
  expect(Buffer.from(await csv.arrayBuffer()).toString('utf8')).toBe(
    '\uFEFFrank,number,nickname,barrier,penalties,points,finish_ms,total_time_ms\r\n',
  );
  expect((await fetch(`${ctx.url}/api/sessions/${sessionId}/results.csv`)).status).toBe(401);
});
