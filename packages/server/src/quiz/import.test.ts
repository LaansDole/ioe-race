import type { Question, Quiz } from '@ioe-race/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, seedQuiz, type TestApp } from '../testing/testApp';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(() => t.close());

const call = (method: 'GET' | 'POST', url: string, payload?: object, cookie: string | null = t.cookie) =>
  t.app.fastify.inject({ method, url, payload, headers: cookie ? { cookie } : {} });

const CSV = [
  'type,prompt,options,answer,timer,backup',
  'mc,Thủ đô của Việt Nam là?,Hà Nội|Huế|Đà Nẵng,Hà Nội,20,',
  'tf,Sông Mê Kông chảy qua Việt Nam.,,đúng,,',
  'tf,Hà Nội nằm ở miền Nam.,,sai,,1',
  'fill,She ___ (go) to school every day.,,goes,,',
  'order,Sắp xếp thành câu,,tôi | yêu | Việt Nam,30,',
  'mc,2 + 3 = ?,4|5|6,2,15,',
].join('\n');

/** A question without ids: options by text, mc answer by option text. */
function content(q: Question) {
  const answer = q.answer;
  return {
    ...q,
    id: '',
    options: q.options.map((o) => o.text),
    answer: answer.type === 'mc' ? q.options.find((o) => o.id === answer.optionId)!.text : answer,
  };
}

describe('POST /api/quizzes/import', () => {
  it('imports pasted CSV into a stored quiz that is ready to host', async () => {
    const res = await call('POST', '/api/quizzes/import', { format: 'csv', text: CSV, title: 'Địa lý lớp 6' });
    expect(res.statusCode).toBe(200);
    const quiz = res.json() as Quiz;
    expect(quiz.title).toBe('Địa lý lớp 6');
    expect(quiz.questions.map((q) => [q.barrierIndex, q.isBackup])).toEqual([
      [0, false],
      [1, false],
      [1, true],
      [2, false],
      [3, false],
      [4, false],
    ]);
    expect((await call('GET', `/api/quizzes/${quiz.id}`)).json()).toEqual(quiz);
    expect((await call('GET', `/api/quizzes/${quiz.id}/validate`)).json()).toEqual({
      errors: [],
      warnings: [0, 2, 3, 4].map((b) => ({ code: 'no_backups', barrierIndex: b })),
    });
  });

  it('export followed by JSON import round-trips a quiz under new ids', async () => {
    const original = seedQuiz(t.app, 5, 1);
    const exported = (await call('GET', `/api/quizzes/${original.id}/export`)).body;
    const res = await call('POST', '/api/quizzes/import', { format: 'json', text: exported });
    expect(res.statusCode).toBe(200);
    const copy = res.json() as Quiz;
    expect(copy.id).not.toBe(original.id);
    expect(copy.title).toBe('Ôn tập Unit 3');
    expect(copy.settings).toEqual(original.settings);
    expect(copy.questions.map(content)).toEqual(original.questions.map(content));
    expect(copy.questions.some((q) => original.questions.some((o) => o.id === q.id))).toBe(false);
  });

  it('rejects bad files with 400 import_failed and row issues, and requires the teacher cookie', async () => {
    const bad = await call('POST', '/api/quizzes/import', {
      format: 'csv',
      text: 'type,prompt,options,answer,timer\ntf,Một,,t,\nmc,Hai,A|B,C,\n',
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'import_failed', issues: [{ row: 2, code: 'bad_answer' }] });

    const json = await call('POST', '/api/quizzes/import', { format: 'json', text: '{"title":' });
    expect(json.statusCode).toBe(400);
    expect(json.json()).toEqual({ error: 'import_failed', issues: [{ row: 0, code: 'bad_json' }] });

    const shape = await call('POST', '/api/quizzes/import', { format: 'xml', text: '<quiz/>' });
    expect(shape.statusCode).toBe(400);
    expect(shape.json()).toEqual({ error: 'bad_request' });

    const anon = await call('POST', '/api/quizzes/import', { format: 'csv', text: CSV }, null);
    expect(anon.statusCode).toBe(401);
    expect(anon.json()).toEqual({ error: 'unauthenticated' });

    expect((await call('GET', '/api/quizzes')).json()).toEqual([]);
  });
});
