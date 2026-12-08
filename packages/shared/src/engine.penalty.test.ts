import { describe, expect, it } from 'vitest';
import {
  addPlayer,
  createRace,
  currentQuestion,
  endRace,
  removePlayer,
  startRace,
  submitAnswer,
  tick,
  type EngineEvent,
  type RaceState,
} from './engine';
import { correctAnswer, makeQuiz, seededRng, wrongAnswer } from './testing/fixtures';

const rng = seededRng(42);

function started(quiz = makeQuiz(5, 1), players = ['p1']): RaceState {
  const state = createRace(quiz);
  players.forEach((id) => addPlayer(state, id, id, 0));
  startRace(state, 0);
  return state;
}

function answer(state: RaceState, playerId: string, now: number, right: boolean): EngineEvent[] {
  const { question } = currentQuestion(state, playerId)!;
  const input = right ? correctAnswer(question) : wrongAnswer(question);
  const r = submitAnswer(state, playerId, question.id, input, now, rng);
  if (!r.ok) throw new Error(r.error);
  return r.events;
}

describe('engine: wrong answers', () => {
  it('a wrong answer keeps the barrier, adds a penalty and swaps in that barrier\'s backup', () => {
    const state = started();
    const events = answer(state, 'p1', 3_000, false);
    expect(events.map((e) => e.kind)).toEqual(['result', 'question']);
    expect(events[0]).toMatchObject({
      correct: false,
      timedOut: false,
      barrierIndex: 0,
      barrier: 0,
      gained: 0,
      points: 0,
      penalties: 1,
      penaltyS: 5,
    });
    expect((events[1] as any).question.id).toBe('q0b0');
    expect((events[1] as any).deadlineMs).toBe(33_000);
    expect(state.players.p1).toMatchObject({ barrier: 0, penalties: 1, wrongAtBarrier: 1, reachedAtMs: 0 });
  });

  it('when the barrier\'s own backups are used up, a random unused backup from the quiz is issued', () => {
    const state = started(makeQuiz(5, 1));
    answer(state, 'p1', 1_000, false); // -> q0b0
    const events = answer(state, 'p1', 2_000, false); // own backups exhausted
    const next = (events[1] as any).question;
    expect(next.isBackup).toBe(true);
    expect(next.barrierIndex).not.toBe(0);
    expect(state.players.p1.usedQuestionIds).toEqual(['q0', 'q0b0', next.id]);
  });

  it('never issues the primary question of a barrier still ahead as a backup', () => {
    const state = started(makeQuiz(5, 0)); // no backups at all
    for (let i = 1; i <= 6; i++) {
      const events = answer(state, 'p1', i * 1_000, false);
      expect((events[1] as any).question.id).toBe('q0');
    }
  });

  it('primaries beyond the configured barrier count join the random pool', () => {
    const state = started(makeQuiz(7, 0, { barrierCount: 5 }));
    const events = answer(state, 'p1', 1_000, false);
    expect(['q5', 'q6']).toContain((events[1] as any).question.id);
  });

  it('when the pool is empty the same primary question is issued again with a fresh deadline', () => {
    const state = started(makeQuiz(5, 0));
    const events = answer(state, 'p1', 2_000, false);
    expect(events[1]).toMatchObject({ kind: 'question', deadlineMs: 32_000 });
    expect((events[1] as any).question.id).toBe('q0');
    expect(state.players.p1.currentQuestionId).toBe('q0');
  });

  it('points are 100 minus 10 per wrong attempt at that barrier, never below 10, and reset per barrier', () => {
    const state = started(makeQuiz(5, 0));
    answer(state, 'p1', 1_000, false);
    answer(state, 'p1', 2_000, false);
    expect(answer(state, 'p1', 3_000, true)[0]).toMatchObject({ gained: 80, points: 80, barrier: 1 });
    expect(answer(state, 'p1', 4_000, true)[0]).toMatchObject({ gained: 100, points: 180, barrier: 2 });
    for (let i = 0; i < 12; i++) answer(state, 'p1', 5_000 + i * 1_000, false);
    expect(answer(state, 'p1', 20_000, true)[0]).toMatchObject({ gained: 10, points: 190, penalties: 14 });
  });
});

describe('engine: timers and limits', () => {
  it('tick before the deadline does nothing', () => {
    const state = started();
    expect(tick(state, 29_999, rng)).toEqual([]);
    expect(state.players.p1.penalties).toBe(0);
  });

  it('tick at the deadline counts as a wrong attempt with timedOut and a null answer', () => {
    const state = started();
    const events = tick(state, 30_000, rng);
    expect(events.map((e) => e.kind)).toEqual(['result', 'question']);
    expect(events[0]).toMatchObject({
      correct: false,
      timedOut: true,
      answer: null,
      msTaken: 30_000,
      atMs: 30_000,
      penalties: 1,
      penaltyS: 5,
    });
    expect((events[1] as any).question.id).toBe('q0b0');
    expect(tick(state, 30_250, rng)).toEqual([]);
  });
  it('a straggler answer right after a timeout is rate limited against the re-issued twin', () => {
    const state = started(makeQuiz(5, 0));
    tick(state, 30_000, rng); // no backups: the same primary id is re-issued
    const q = currentQuestion(state, 'p1')!.question;
    expect(submitAnswer(state, 'p1', q.id, correctAnswer(q), 30_100, rng)).toEqual({
      ok: false,
      error: 'rate_limited',
    });
    expect(state.players.p1.penalties).toBe(1);
    expect(submitAnswer(state, 'p1', q.id, correctAnswer(q), 30_500, rng).ok).toBe(true);
    expect(state.players.p1.barrier).toBe(1);
  });

  it('a second submission within 500 ms is rate limited; at 500 ms it is accepted', () => {
    const state = started();
    answer(state, 'p1', 1_000, false);
    const q = currentQuestion(state, 'p1')!.question;
    expect(submitAnswer(state, 'p1', q.id, correctAnswer(q), 1_499, rng)).toEqual({
      ok: false,
      error: 'rate_limited',
    });
    expect(state.players.p1).toMatchObject({ barrier: 0, penalties: 1 });
    expect(submitAnswer(state, 'p1', q.id, correctAnswer(q), 1_500, rng).ok).toBe(true);
    expect(state.players.p1.barrier).toBe(1);
  });

  it('the race ends with reason timeLimit when the race clock reaches the limit', () => {
    const state = started(makeQuiz(5, 1, { raceLimitS: 60 }), ['p1', 'p2']);
    answer(state, 'p1', 1_000, true);
    expect(tick(state, 59_999, rng).some((e) => e.kind === 'raceEnd')).toBe(false);
    const events = tick(state, 60_000, rng);
    expect(events).toEqual([{ kind: 'raceEnd', reason: 'timeLimit' }]);
    expect(state.status).toBe('ended');
    expect(currentQuestion(state, 'p1')).toBeNull();
    expect(submitAnswer(state, 'p1', 'q1', { type: 'tf', value: true }, 60_001, rng)).toEqual({
      ok: false,
      error: 'not_running',
    });
    expect(tick(state, 61_000, rng)).toEqual([]);
  });

  it('endRace by the teacher is idempotent', () => {
    const state = started();
    expect(endRace(state, 'teacher')).toEqual([{ kind: 'raceEnd', reason: 'teacher' }]);
    expect(endRace(state, 'teacher')).toEqual([]);
    expect(state.endReason).toBe('teacher');
  });

  it('kicking the only unfinished player ends the race; kicking the only player does not', () => {
    const state = started(makeQuiz(5, 1), ['p1', 'p2']);
    for (let i = 0; i < 5; i++) answer(state, 'p1', 1_000 * (i + 1), true);
    expect(removePlayer(state, 'p2')).toEqual([{ kind: 'raceEnd', reason: 'allFinished' }]);

    const solo = started(makeQuiz(5, 1), ['p1']);
    expect(removePlayer(solo, 'p1')).toEqual([]);
    expect(solo.status).toBe('running');
    expect(removePlayer(solo, 'nobody')).toEqual([]);
  });
});
