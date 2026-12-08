import { DEFAULT_SETTINGS, quizInputSchema, type Quiz, type QuizInput } from '@ioe-race/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, seedQuiz, type TestApp } from '../testing/testApp';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(() => t.close());

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
const call = (method: Method, url: string, payload?: object, cookie: string | null = t.cookie) =>
  t.app.fastify.inject({ method, url, payload, headers: cookie ? { cookie } : {} });
const ids = async () => ((await call('GET', '/api/quizzes')).json() as { id: string }[]).map((s) => s.id);

describe('quiz routes', () => {
  it('every quiz route answers 401 unauthenticated without a live teacher session', async () => {
    const quiz = seedQuiz(t.app);
    const routes: [Method, string][] = [
      ['GET', '/api/quizzes'],
      ['POST', '/api/quizzes'],
      ['GET', `/api/quizzes/${quiz.id}`],
      ['PUT', `/api/quizzes/${quiz.id}`],
      ['DELETE', `/api/quizzes/${quiz.id}`],
      ['POST', `/api/quizzes/${quiz.id}/duplicate`],
      ['GET', `/api/quizzes/${quiz.id}/validate`],
      ['GET', `/api/quizzes/${quiz.id}/export`],
    ];
    for (const [method, url] of routes) {
      for (const cookie of [null, 'sid=forged']) {
        const payload = method === 'POST' || method === 'PUT' ? { title: 'x' } : undefined;
        const res = await call(method, url, payload, cookie);
        expect(res.statusCode, `${method} ${url}`).toBe(401);
        expect(res.json()).toEqual({ error: 'unauthenticated' });
      }
    }
    expect(t.app.deps.quizzes.get(quiz.id)).toEqual(quiz);
  });

  it('POST creates an empty quiz with default settings and GET lists quizzes newest first', async () => {
    const a = (await call('POST', '/api/quizzes', { title: '  Kiểm tra 15 phút ' })).json() as Quiz;
    expect(a).toMatchObject({ title: 'Kiểm tra 15 phút', settings: DEFAULT_SETTINGS, questions: [] });
    const b = (await call('POST', '/api/quizzes', { title: '   ' })).json() as Quiz;
    expect(b.title).toBe('Bộ câu hỏi mới');
    expect(await ids()).toEqual([b.id, a.id]);

    const bad = await call('POST', '/api/quizzes', { title: 5 });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'bad_request' });
  });

  it('GET returns the full quiz with answers; unknown ids are 404 not_found', async () => {
    const quiz = seedQuiz(t.app);
    expect((await call('GET', `/api/quizzes/${quiz.id}`)).json()).toEqual(quiz);
    const missing = await call('GET', '/api/quizzes/nope');
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'not_found' });
  });

  it('PUT replaces title, settings and questions keeping their ids; malformed input is 400 bad_request', async () => {
    const quiz = seedQuiz(t.app, 5, 1);
    const primaries = quiz.questions.filter((q) => !q.isBackup);
    const input: QuizInput = {
      title: 'Unit 4: Thì quá khứ đơn',
      settings: { raceLimitS: 300, penaltyS: 10, barrierCount: null },
      questions: primaries,
    };
    const res = await call('PUT', `/api/quizzes/${quiz.id}`, input);
    expect(res.statusCode).toBe(200);
    const saved = res.json() as Quiz;
    expect(saved).toMatchObject({ id: quiz.id, title: input.title, settings: input.settings });
    expect(saved.questions).toEqual(primaries);
    expect((await call('GET', `/api/quizzes/${quiz.id}`)).json()).toEqual(saved);

    const bads = [
      { ...input, questions: [{ ...primaries[0], type: 'essay' }] },
      { ...input, owner: 'someone' },
      { title: 'Thiếu settings', questions: [] },
    ];
    for (const bad of bads) {
      const r = await call('PUT', `/api/quizzes/${quiz.id}`, bad);
      expect(r.statusCode).toBe(400);
      expect(r.json()).toEqual({ error: 'bad_request' });
    }
    const missing = await call('PUT', '/api/quizzes/nope', input);
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'not_found' });
  });

  it('DELETE removes the quiz and duplicate copies it with a (bản sao) title', async () => {
    const quiz = seedQuiz(t.app);
    const dup = await call('POST', `/api/quizzes/${quiz.id}/duplicate`);
    expect(dup.statusCode).toBe(200);
    const copy = dup.json() as Quiz;
    expect(copy.title).toBe('Ôn tập Unit 3 (bản sao)');
    expect(copy.questions.map((q) => q.prompt)).toEqual(quiz.questions.map((q) => q.prompt));

    const del = await call('DELETE', `/api/quizzes/${quiz.id}`);
    expect(del.statusCode).toBe(200);
    expect(del.json()).toEqual({});
    expect((await call('DELETE', `/api/quizzes/${quiz.id}`)).statusCode).toBe(404);
    expect((await call('POST', `/api/quizzes/${quiz.id}/duplicate`)).statusCode).toBe(404);
    expect(await ids()).toEqual([copy.id]);
  });

  it('validate returns the hosting errors and warnings of the stored quiz', async () => {
    const ready = seedQuiz(t.app, 5, 0);
    expect((await call('GET', `/api/quizzes/${ready.id}/validate`)).json()).toEqual({
      errors: [],
      warnings: [0, 1, 2, 3, 4].map((b) => ({ code: 'no_backups', barrierIndex: b })),
    });
    const empty = (await call('POST', '/api/quizzes', { title: 'Trống' })).json() as Quiz;
    expect((await call('GET', `/api/quizzes/${empty.id}/validate`)).json()).toEqual({
      errors: [{ code: 'too_few_barriers' }],
      warnings: [],
    });
    expect((await call('GET', '/api/quizzes/nope/validate')).statusCode).toBe(404);
  });

  it('export downloads the quiz as QuizInput JSON without question ids', async () => {
    const quiz = seedQuiz(t.app);
    const res = await call('GET', `/api/quizzes/${quiz.id}/export`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="ve-dich-quiz.json"; filename*=UTF-8''${encodeURIComponent('Ôn tập Unit 3')}.json`,
    );
    const body = JSON.parse(res.body);
    expect(quizInputSchema.safeParse(body).success).toBe(true);
    expect(body).toEqual({
      title: quiz.title,
      settings: quiz.settings,
      questions: quiz.questions.map(({ id: _id, ...q }) => q),
    });
  });
  it('A12: import and save accept bodies up to 2 MiB and answer 413 too_large beyond that', async () => {
    const quiz = seedQuiz(t.app);
    const body = (bytes: number) => JSON.stringify({ format: 'csv', text: 'x'.repeat(bytes) });
    const send = (method: Method, url: string, payload: string) =>
      t.app.fastify.inject({ method, url, payload, headers: { cookie: t.cookie, 'content-type': 'application/json' } });
    for (const [method, url] of [['POST', '/api/quizzes/import'], ['PUT', `/api/quizzes/${quiz.id}`]] as [Method, string][]) {
      const big = await send(method, url, body(2 * 1024 * 1024));
      expect(big.statusCode, url).toBe(413);
      expect(big.json(), url).toEqual({ error: 'too_large' });
      // 1.5 MiB is over Fastify's 1 MiB default but inside the route's limit: it is parsed and judged on content.
      expect((await send(method, url, body(1536 * 1024))).statusCode, url).toBe(400);
    }
    // Other routes keep the default limit, with the same error code.
    const other = await send('POST', '/api/quizzes', JSON.stringify({ title: 'x'.repeat(1100 * 1024) }));
    expect(other.statusCode).toBe(413);
    expect(other.json()).toEqual({ error: 'too_large' });
  });
});
