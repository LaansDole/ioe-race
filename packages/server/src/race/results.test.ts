import { setTimeout as sleep } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { computeResults, currentQuestion, type Question, type ResultRow } from '@ioe-race/shared';
import { correctAnswer, wrongAnswer } from '@ioe-race/shared/testing';
import type { App } from '../app';
import { createTestApp, seedQuiz } from '../testing/testApp';
import { resultsCsv } from './csv';

async function untilRunning(app: App, sessionId: string): Promise<void> {
  while (app.sessions.get(sessionId)!.status !== 'running') await sleep(5);
}

function answer(app: App, sessionId: string, playerId: string, byId: Map<string, Question>, correct: boolean): void {
  const q = byId.get(currentQuestion(app.sessions.get(sessionId)!.race, playerId)!.question.id)!;
  expect(app.sessions.answer(sessionId, playerId, { questionId: q.id, answer: correct ? correctAnswer(q) : wrongAnswer(q) })).toEqual({ ok: true });
}

/** computeResults over raw attempt and player rows, read with SQL rather than through the repository. */
function fromAttemptTable(app: App, sessionId: string, barrierCount: number, penaltyS: number): ResultRow[] {
  const players = app.deps.db
    .prepare('SELECT id, nickname, car_index FROM player WHERE session_id = ? AND kicked = 0')
    .all(sessionId) as { id: string; nickname: string; car_index: number }[];
  const attempts = app.deps.db
    .prepare('SELECT player_id, barrier_index, correct, at_ms FROM attempt WHERE session_id = ? ORDER BY id')
    .all(sessionId) as { player_id: string; barrier_index: number; correct: number; at_ms: number }[];
  return computeResults(
    players.map((p) => ({ id: p.id, nickname: p.nickname, carIndex: p.car_index })),
    attempts.map((a) => ({ playerId: a.player_id, barrierIndex: a.barrier_index, correct: a.correct === 1, atMs: a.at_ms })),
    barrierCount,
    penaltyS,
  );
}

it('results.csv equals computeResults over the attempt table', async () => {
  let t = 1_000;
  const ctx = await createTestApp({ now: () => t });
  try {
    const { app } = ctx;
    const quiz = seedQuiz(app, 5, 1, { penaltyS: 5 });
    const byId = new Map(quiz.questions.map((q) => [q.id, q]));
    const created = app.sessions.create(quiz.id);
    if (!created.ok) throw new Error(created.error);
    const { sessionId, pin } = created;
    const ids = ['An', 'Bình', 'Chi', 'Dũng'].map((name) => {
      const r = app.sessions.join(pin, name);
      if (!r.ok) throw new Error(r.error);
      return r.player.id;
    });
    expect(app.sessions.hostKick(sessionId, ids[3])).toEqual({ ok: true });
    expect(app.sessions.hostStart(sessionId)).toEqual({ ok: true });
    await untilRunning(app, sessionId);

    // An: all correct. Bình: one wrong answer at every barrier. Chi: two correct, then nothing.
    const moves: Record<string, boolean[]> = {
      [ids[0]]: [true, true, true, true, true],
      [ids[1]]: [false, true, false, true, false, true, false, true, false, true],
      [ids[2]]: [true, true],
    };
    for (let step = 0; step < 10; step++) {
      t += 600;
      for (const [playerId, list] of Object.entries(moves)) {
        if (step < list.length) answer(app, sessionId, playerId, byId, list[step]);
      }
    }
    expect(app.sessions.hostEnd(sessionId)).toEqual({ ok: true });

    const expected = fromAttemptTable(app, sessionId, 5, 5);
    expect(expected.map((r) => [r.nickname, r.barrier, r.penalties, r.points, r.finishMs, r.totalTimeMs])).toEqual([
      ['An', 5, 0, 500, 3_000, 3_000],
      ['Bình', 5, 5, 450, 6_000, 31_000],
      ['Chi', 2, 0, 200, null, null],
    ]);

    const csv = await fetch(`${ctx.url}/api/sessions/${sessionId}/results.csv`, { headers: { cookie: ctx.cookie } });
    expect(csv.headers.get('content-disposition')).toBe(`attachment; filename="ve-dich-${pin}.csv"`);
    const text = Buffer.from(await csv.arrayBuffer()).toString('utf8');
    expect(text).toBe(resultsCsv(expected));
    expect(text).not.toContain('Dũng');
    const json = await (await fetch(`${ctx.url}/api/sessions/${sessionId}/results`, { headers: { cookie: ctx.cookie } })).json();
    expect(json).toEqual(expected);
  } finally {
    await ctx.close();
  }
});

it('a late joiner is ranked from the attempt log and timed on the race clock, not from joining', async () => {
  // Note for C3 (Task C1.7): results always come from computeResults over the attempt
  // table, never from rank(state). A late joiner starts at barrier 0 at the current race
  // time, and its finish time is race-clock time since the start, not since it joined.
  let t = 0;
  const ctx = await createTestApp({ now: () => t });
  try {
    const { app } = ctx;
    const quiz = seedQuiz(app, 5, 0);
    const byId = new Map(quiz.questions.map((q) => [q.id, q]));
    const created = app.sessions.create(quiz.id);
    if (!created.ok) throw new Error(created.error);
    const { sessionId, pin } = created;
    const early = app.sessions.join(pin, 'Sớm');
    if (!early.ok) throw new Error(early.error);
    app.sessions.hostStart(sessionId);
    await untilRunning(app, sessionId);

    t += 5_000;
    const late = app.sessions.join(pin, 'Muộn');
    if (!late.ok) throw new Error(late.error);
    expect(late.session.status).toBe('running');
    expect(currentQuestion(app.sessions.get(sessionId)!.race, late.player.id)!.question.barrierIndex).toBe(0);
    for (let i = 0; i < 5; i++) {
      t += 600;
      answer(app, sessionId, late.player.id, byId, true);
    }
    expect(app.sessions.hostEnd(sessionId)).toEqual({ ok: true });

    const results = app.sessions.results(sessionId)!;
    expect(results.map((r) => [r.nickname, r.rank, r.barrier, r.finishMs, r.totalTimeMs])).toEqual([
      ['Muộn', 1, 5, 8_000, 8_000],
      ['Sớm', 2, 0, null, null],
    ]);
    expect(results).toEqual(fromAttemptTable(app, sessionId, 5, 5));
  } finally {
    await ctx.close();
  }
});
