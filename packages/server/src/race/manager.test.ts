import { expect, it, vi } from 'vitest';
import { MAX_PLAYERS, currentQuestion, publicQuestionSchema, type QuestionMsg, type ResultRow } from '@ioe-race/shared';
import { createHarness } from '../testing/managerHarness';
import { rooms } from './manager';

async function running(h = createHarness(), quiz = h.seed(), names = ['An']) {
  const { sessionId, pin } = h.host(quiz);
  const ids = names.map((n) => h.join(pin, n).playerId);
  expect(h.manager.hostStart(sessionId)).toEqual({ ok: true });
  await h.flush();
  return { h, sessionId, pin, ids };
}

it('create refuses a missing or invalid quiz and gives a 6-digit PIN to a valid one', () => {
  const h = createHarness();
  expect(h.manager.create('nope')).toEqual({ ok: false, error: 'not_found' });
  const bad = h.manager.create(h.seed(3).id);
  if (bad.ok || bad.error !== 'quiz_invalid') throw new Error('expected quiz_invalid');
  expect(bad.issues.map((i) => i.code)).toContain('too_few_barriers');
  const ok = h.manager.create(h.seed(5).id);
  expect(ok.ok && ok.pin).toMatch(/^\d{6}$/);
  expect(ok.ok && h.manager.info(ok.sessionId)).toMatchObject({ status: 'lobby', barrierCount: 5, raceElapsedMs: 0 });
});

it('join checks the PIN, the nickname, duplicates and the 50-player cap', () => {
  const h = createHarness();
  const { pin } = h.host(h.seed());
  const wrong = pin === '999999' ? '999998' : '999999';
  expect(h.manager.join(wrong, 'An')).toEqual({ ok: false, error: 'bad_pin' });
  expect(h.manager.join(pin, '   ')).toEqual({ ok: false, error: 'bad_nickname' });
  const first = h.manager.join(pin, '  An ');
  expect(first.ok && first.player).toEqual({ id: expect.any(String), nickname: 'An', carIndex: 0, connected: true });
  expect(first.ok && first.playerToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
  expect(h.manager.join(pin, 'AN')).toEqual({ ok: false, error: 'nickname_taken' });
  for (let i = 2; i <= MAX_PLAYERS; i++) h.join(pin, `Học sinh ${i}`);
  expect(h.manager.join(pin, 'Người 51')).toEqual({ ok: false, error: 'session_full' });
});

it('connect changes in the lobby are broadcast to watchers and stored', () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const a = h.join(pin, 'An');
  const watch = rooms.watch(sessionId);
  expect(h.to(watch, 'lobby').at(-1)).toEqual({
    players: [{ id: a.playerId, nickname: 'An', carIndex: 0, connected: true }],
  });
  h.manager.disconnect(sessionId, a.playerId);
  expect(h.to(watch, 'lobby').at(-1).players[0].connected).toBe(false);
  expect(h.repo.listPlayers(sessionId)[0].connected).toBe(false);
  expect(h.manager.snapshot(sessionId).players).toEqual([
    { id: a.playerId, nickname: 'An', carIndex: 0, connected: false, barrier: 0, penalties: 0, points: 0, reachedAtMs: 0, finishMs: null },
  ]);
});

it('start counts down to everyone, then starts the race and sends each player only a public question', async () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  expect(h.manager.hostStart(sessionId)).toEqual({ ok: false, error: 'no_players' });
  const a = h.join(pin, 'An');
  expect(h.manager.hostStart(sessionId)).toEqual({ ok: true });
  expect(h.manager.hostStart(sessionId)).toEqual({ ok: false, error: 'not_in_lobby' });
  expect(h.manager.get(sessionId)!.status).toBe('countdown');
  const everyone = [rooms.watch(sessionId), rooms.players(sessionId)];
  for (const room of everyone) expect(h.to(room, 'countdown')).toEqual([{ ms: 0 }]);
  await h.flush();
  for (const room of everyone) expect(h.to(room, 'state')).toEqual([{ status: 'running', raceElapsedMs: 0 }]);
  const [q] = h.to(rooms.player(a.playerId), 'question') as QuestionMsg[];
  expect(publicQuestionSchema.parse(q.question)).toEqual(q.question);
  expect(q).toMatchObject({ remainingMs: 30_000, barrierIndex: 0, barrierCount: 5, raceElapsedMs: 0 });
  expect(JSON.stringify(q)).not.toContain('"answer"');
});

it('a correct answer advances the player, notifies player and watchers, and logs the attempt', async () => {
  const { h, sessionId, ids } = await running();
  const [a] = ids;
  h.advance(2_000);
  expect(h.answerCurrent(sessionId, a, true)).toEqual({ ok: true });
  expect(h.to(rooms.player(a), 'result')).toEqual([
    { correct: true, timedOut: false, barrier: 1, gained: 100, points: 100, penalties: 0, penaltyS: 0 },
  ]);
  expect(h.to(rooms.watch(sessionId), 'progress')).toEqual([
    { id: a, nickname: 'An', carIndex: 0, connected: true, barrier: 1, penalties: 0, points: 100, reachedAtMs: 2_000, finishMs: null },
  ]);
  expect(h.to(rooms.player(a), 'question').at(-1)).toMatchObject({ barrierIndex: 1, remainingMs: 30_000, raceElapsedMs: 2_000 });
  expect(h.repo.listAttempts(sessionId)).toEqual([
    expect.objectContaining({ playerId: a, barrierIndex: 0, correct: true, timedOut: false, msTaken: 2_000, atMs: 2_000 }),
  ]);
});

it('answer errors: bad_payload, not_running, stale_question and the 500 ms rate limit on the race clock', async () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const a = h.join(pin, 'An').playerId;
  const tf = { type: 'tf', value: true };
  expect(h.manager.answer(sessionId, a, { questionId: 'q', answer: tf })).toEqual({ ok: false, error: 'not_running' });
  h.manager.hostStart(sessionId);
  await h.flush();
  const current = () => currentQuestion(h.manager.get(sessionId)!.race, a)!.question.id;
  expect(h.manager.answer(sessionId, a, null)).toEqual({ ok: false, error: 'bad_payload' });
  expect(h.manager.answer(sessionId, a, { questionId: current(), answer: { type: 'essay' } })).toEqual({ ok: false, error: 'bad_payload' });
  expect(h.manager.answer(sessionId, a, { questionId: 7, answer: tf })).toEqual({ ok: false, error: 'bad_payload' });
  expect(h.manager.answer(sessionId, a, { questionId: 'old', answer: tf })).toEqual({ ok: false, error: 'stale_question' });
  h.advance(1_000);
  expect(h.answerCurrent(sessionId, a, false)).toEqual({ ok: true });
  h.advance(499);
  expect(h.answerCurrent(sessionId, a, true)).toEqual({ ok: false, error: 'rate_limited' });
  h.advance(1);
  expect(h.answerCurrent(sessionId, a, true)).toEqual({ ok: true });
});

it('finishing every barrier sends finished with the rank, and the last finisher ends the race', async () => {
  const h = createHarness();
  const { sessionId, ids } = await running(h, h.seed(5, 0), ['An', 'Bình']);
  const [a, b] = ids;
  for (let i = 0; i < 5; i++) {
    h.advance(600);
    expect(h.answerCurrent(sessionId, a, true)).toEqual({ ok: true });
  }
  expect(h.to(rooms.player(a), 'finished')).toEqual([{ rank: 1, finishMs: 3_000, totalTimeMs: 3_000, points: 500 }]);
  for (let i = 0; i < 6; i++) {
    h.advance(600);
    expect(h.answerCurrent(sessionId, b, i > 0)).toEqual({ ok: true });
  }
  expect(h.to(rooms.player(b), 'finished')).toEqual([{ rank: 2, finishMs: 6_600, totalTimeMs: 11_600, points: 490 }]);
  expect(h.manager.get(sessionId)!.status).toBe('ended');
  for (const room of [rooms.watch(sessionId), rooms.players(sessionId)]) {
    expect(h.to(room, 'state').at(-1)).toEqual({ status: 'ended', raceElapsedMs: 6_600 });
  }
  const results = h.to(rooms.watch(sessionId), 'raceEnd')[0].results as ResultRow[];
  expect(results.map((r) => [r.nickname, r.rank, r.finishMs, r.totalTimeMs])).toEqual([
    ['An', 1, 3_000, 3_000],
    ['Bình', 2, 6_600, 11_600],
  ]);
  expect(h.manager.answer(sessionId, a, { questionId: 'x', answer: { type: 'tf', value: true } })).toEqual({ ok: false, error: 'not_running' });
});

it('the race limit ends the race; watchers get every row and each player the top 3 plus their own', async () => {
  const h = createHarness();
  const { sessionId, ids } = await running(h, h.seed(5, 1, { raceLimitS: 60 }), ['Xe 1', 'Xe 2', 'Xe 3', 'Xe 4', 'Xe 5']);
  h.advance(59_999);
  h.manager.tickAll();
  expect(h.to(rooms.watch(sessionId), 'raceEnd')).toEqual([]);
  h.advance(1);
  h.manager.tickAll();
  expect(h.to(rooms.watch(sessionId), 'raceEnd')[0].results).toHaveLength(5);
  const ranksSeenBy = (id: string) => (h.to(rooms.player(id), 'raceEnd')[0].results as ResultRow[]).map((r) => r.rank);
  expect(ranksSeenBy(ids[0])).toEqual([1, 2, 3]);
  expect(ranksSeenBy(ids[4])).toEqual([1, 2, 3, 5]);
  expect(h.repo.getSession(sessionId)).toMatchObject({ status: 'ended', endedAt: h.clock.t });
});

it('kick tells the player, disconnects its sockets, updates the lobby and keeps it out of results', () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const a = h.join(pin, 'An');
  const b = h.join(pin, 'Bình');
  expect(h.manager.hostKick(sessionId, 'nobody')).toEqual({ ok: false, error: 'unknown_player' });
  expect(h.manager.hostKick(sessionId, b.playerId)).toEqual({ ok: true });
  expect(h.to(rooms.player(b.playerId), 'kicked')).toEqual([{}]);
  expect(h.disconnected).toEqual([rooms.player(b.playerId)]);
  expect(h.to(rooms.watch(sessionId), 'lobby').at(-1).players.map((p: { id: string }) => p.id)).toEqual([a.playerId]);
  expect(h.repo.listPlayers(sessionId).find((p) => p.id === b.playerId)!.kicked).toBe(true);
  expect(h.manager.results(sessionId)!.map((r) => r.nickname)).toEqual(['An']);
  expect(h.manager.resume(b.token)).toEqual({ ok: false, error: 'kicked' });
  expect(h.manager.resume('nope')).toEqual({ ok: false, error: 'bad_token' });
});

it('kicking during the race also sends the lobby list, and kicking the last unfinished player ends the race', async () => {
  const h = createHarness();
  const { sessionId, ids } = await running(h, h.seed(5, 0), ['An', 'Bình']);
  const [a, b] = ids;
  for (let i = 0; i < 5; i++) {
    h.advance(600);
    h.answerCurrent(sessionId, a, true);
  }
  expect(h.manager.get(sessionId)!.status).toBe('running');
  expect(h.manager.hostKick(sessionId, b)).toEqual({ ok: true });
  expect(h.to(rooms.watch(sessionId), 'lobby').at(-1)).toEqual({
    players: [{ id: a, nickname: 'An', carIndex: 0, connected: true }],
  });
  expect(h.manager.get(sessionId)!.status).toBe('ended');
  expect(h.to(rooms.watch(sessionId), 'raceEnd')[0].results.map((r: ResultRow) => r.nickname)).toEqual(['An']);
});

it('A17: an answer after the question deadline is the timeout itself, not graded until the next tick', async () => {
  const { h, sessionId, ids } = await running();
  const before = currentQuestion(h.manager.get(sessionId)!.race, ids[0])!;
  h.advance(before.question.timerS * 1000); // exactly at the deadline; no tick has run
  expect(h.answerCurrent(sessionId, ids[0], true)).toEqual({ ok: false, error: 'expired' });
  expect(h.repo.listAttempts(sessionId)).toMatchObject([{ playerId: ids[0], correct: false, timedOut: true, answer: null }]);
  expect(h.to(rooms.player(ids[0]), 'result').at(-1)).toMatchObject({ correct: false, timedOut: true, barrier: 0 });
  expect(h.to(rooms.player(ids[0]), 'question')).toHaveLength(2);
  expect(h.manager.get(sessionId)!.race.players[ids[0]]).toMatchObject({ barrier: 0, penalties: 1 });
});

it('A18: a kicked nickname cannot rejoin that session', () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const minh = h.join(pin, 'Minh');
  expect(h.manager.hostKick(sessionId, minh.playerId)).toEqual({ ok: true });
  expect(h.manager.join(pin, 'Minh')).toEqual({ ok: false, error: 'kicked' });
  expect(h.manager.join(pin, '  mINH ')).toEqual({ ok: false, error: 'kicked' });
  expect(h.manager.join(pin, 'Lan').ok).toBe(true);
  // The ban is for that race only.
  expect(h.manager.join(h.host(h.seed()).pin, 'Minh').ok).toBe(true);
});

it('A19: PINs are not drawn from the race rng', () => {
  // Both harnesses seed config.rng identically; PINs drawn from it would repeat.
  const pins = () => {
    const h = createHarness();
    return [1, 2, 3].map(() => h.host(h.seed()).pin);
  };
  expect(pins()).not.toEqual(pins());
});

it('a snapshot taken during the countdown carries the time left, and none once the race runs (B13)', () => {
  vi.useFakeTimers();
  try {
    const h = createHarness({ countdownMs: 3000 });
    const { sessionId, pin } = h.host(h.seed());
    h.join(pin, 'An');
    expect(h.manager.snapshot(sessionId).countdown).toBeUndefined();
    h.manager.hostStart(sessionId);
    expect(h.manager.snapshot(sessionId).countdown).toEqual({ ms: 3000, remainingMs: 3000 });
    h.clock.t += 1200;
    expect(h.manager.snapshot(sessionId).countdown).toEqual({ ms: 3000, remainingMs: 1800 });
    vi.advanceTimersByTime(3000);
    expect(h.manager.snapshot(sessionId).session.status).toBe('running');
    expect(h.manager.snapshot(sessionId).countdown).toBeUndefined();
    h.manager.close();
  } finally {
    vi.useRealTimers();
  }
});
