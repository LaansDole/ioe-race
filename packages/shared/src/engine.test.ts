import { describe, expect, it } from 'vitest';
import {
  addPlayer,
  createRace,
  currentQuestion,
  removePlayer,
  startRace,
  submitAnswer,
  type EngineEvent,
  type RaceState,
} from './engine';
import { correctAnswer, makeQuiz, seededRng } from './testing/fixtures';

const rng = seededRng(1);

function started(barriers = 5, players = ['p1', 'p2']): RaceState {
  const state = createRace(makeQuiz(barriers, 1));
  players.forEach((id) => addPlayer(state, id, id.toUpperCase(), 0));
  startRace(state, 0);
  return state;
}

/** Answer the player's current question correctly at time `now`. */
function pass(state: RaceState, playerId: string, now: number): EngineEvent[] {
  const { question } = currentQuestion(state, playerId)!;
  const r = submitAnswer(state, playerId, question.id, correctAnswer(question), now, rng);
  if (!r.ok) throw new Error(r.error);
  return r.events;
}

describe('engine: lobby and start', () => {
  it('createRace uses one barrier per primary question, or the configured smaller count', () => {
    expect(createRace(makeQuiz(6, 2)).barrierCount).toBe(6);
    expect(createRace(makeQuiz(6, 2, { barrierCount: 5 })).barrierCount).toBe(5);
    expect(createRace(makeQuiz(6, 2, { barrierCount: 30 })).barrierCount).toBe(6);
    expect(createRace(makeQuiz(6, 2)).status).toBe('lobby');
  });

  it('addPlayer hands out car indexes in join order and never reuses one after a removal', () => {
    const state = createRace(makeQuiz());
    expect(addPlayer(state, 'a', 'An', 0).player.carIndex).toBe(0);
    expect(addPlayer(state, 'b', 'Bình', 0).player.carIndex).toBe(1);
    removePlayer(state, 'a');
    expect(addPlayer(state, 'c', 'Chi', 0).player.carIndex).toBe(2);
    expect(state.order).toEqual(['b', 'c']);
    expect(addPlayer(state, 'd', 'Dũng', 0).events).toEqual([]);
  });

  it('startRace issues the primary question of barrier 0 to every player with a deadline', () => {
    const state = createRace(makeQuiz());
    addPlayer(state, 'p1', 'P1', 0);
    addPlayer(state, 'p2', 'P2', 0);
    const events = startRace(state, 0);
    expect(state.status).toBe('running');
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ kind: 'question', playerId: 'p1', deadlineMs: 30_000 });
    expect((events[0] as any).question.id).toBe('q0');
    expect(currentQuestion(state, 'p2')).toMatchObject({ deadlineMs: 30_000 });
    expect(() => startRace(state, 0)).toThrow('not_in_lobby');
  });
});

describe('engine: answering correctly', () => {
  it('a correct answer passes the barrier, scores 100 and issues the next primary question', () => {
    const state = started();
    const events = pass(state, 'p1', 4_000);
    expect(events.map((e) => e.kind)).toEqual(['result', 'question']);
    expect(events[0]).toMatchObject({
      kind: 'result',
      playerId: 'p1',
      questionId: 'q0',
      barrierIndex: 0,
      correct: true,
      timedOut: false,
      msTaken: 4_000,
      atMs: 4_000,
      gained: 100,
      barrier: 1,
      points: 100,
      penalties: 0,
      penaltyS: 0,
    });
    expect((events[1] as any).question.id).toBe('q1');
    expect((events[1] as any).deadlineMs).toBe(34_000);
    expect(state.players.p1).toMatchObject({ barrier: 1, reachedAtMs: 4_000, finishMs: null });
    expect(state.players.p2.barrier).toBe(0);
  });

  it('passing the last barrier finishes the player and stops issuing questions', () => {
    const state = started(5);
    let events: EngineEvent[] = [];
    for (let i = 0; i < 5; i++) events = pass(state, 'p1', 1_000 * (i + 1));
    expect(events.map((e) => e.kind)).toEqual(['result', 'finished']);
    expect(events[1]).toEqual({ kind: 'finished', playerId: 'p1', finishMs: 5_000 });
    expect(state.players.p1).toMatchObject({ barrier: 5, points: 500, finishMs: 5_000, currentQuestionId: null });
    expect(currentQuestion(state, 'p1')).toBeNull();
    expect(state.status).toBe('running');
  });

  it('the race ends with reason allFinished when the last player finishes', () => {
    const state = started(5, ['p1', 'p2']);
    for (let i = 0; i < 5; i++) pass(state, 'p1', 1_000 * (i + 1));
    let events: EngineEvent[] = [];
    for (let i = 0; i < 5; i++) events = pass(state, 'p2', 10_000 + 1_000 * i);
    expect(events.map((e) => e.kind)).toEqual(['result', 'finished', 'raceEnd']);
    expect(events[2]).toEqual({ kind: 'raceEnd', reason: 'allFinished' });
    expect(state.status).toBe('ended');
    expect(state.endReason).toBe('allFinished');
  });

  it('rejects answers that cannot count, without changing state', () => {
    const lobby = createRace(makeQuiz());
    addPlayer(lobby, 'p1', 'P1', 0);
    expect(submitAnswer(lobby, 'p1', 'q0', { type: 'mc', optionId: 'q0-b' }, 0, rng)).toEqual({
      ok: false,
      error: 'not_running',
    });

    const state = started(5, ['p1']);
    expect(submitAnswer(state, 'ghost', 'q0', { type: 'mc', optionId: 'q0-b' }, 1, rng)).toEqual({
      ok: false,
      error: 'unknown_player',
    });
    expect(submitAnswer(state, 'p1', 'q3', { type: 'mc', optionId: 'q0-b' }, 1, rng)).toEqual({
      ok: false,
      error: 'stale_question',
    });
    expect(state.players.p1).toMatchObject({ barrier: 0, penalties: 0, lastAnswerAtMs: null });

    for (let i = 0; i < 5; i++) pass(state, 'p1', 1_000 * (i + 1));
    expect(submitAnswer(state, 'p1', 'q4', { type: 'mc', optionId: 'x' }, 9_000, rng).ok).toBe(false);
  });

  it('a player who joins while the race is running starts at barrier 0 at the current time', () => {
    const state = started(5, ['p1']);
    const { player, events } = addPlayer(state, 'late', 'Late', 60_000);
    expect(player).toMatchObject({ barrier: 0, reachedAtMs: 60_000, carIndex: 1 });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: 'question', playerId: 'late', deadlineMs: 90_000 });
  });
});

describe('engine: answers after the question deadline (review A17)', () => {
  it('a correct answer at or after the deadline is a timeout, with no grace until the next tick', () => {
    const state = started(5, ['p1']);
    const { question, deadlineMs } = currentQuestion(state, 'p1')!;
    const r = submitAnswer(state, 'p1', question.id, correctAnswer(question), deadlineMs, rng);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toBe('expired');
    expect(r.events?.[0]).toMatchObject({ kind: 'result', correct: false, timedOut: true, answer: null, atMs: deadlineMs });
    expect(r.events?.[1]).toMatchObject({ kind: 'question', playerId: 'p1' });
    expect(state.players.p1).toMatchObject({ barrier: 0, penalties: 1, points: 0 });
  });

  it('one millisecond before the deadline still counts', () => {
    const state = started(5, ['p1']);
    const { question, deadlineMs } = currentQuestion(state, 'p1')!;
    const r = submitAnswer(state, 'p1', question.id, correctAnswer(question), deadlineMs - 1, rng);
    expect(r.ok).toBe(true);
    expect(state.players.p1.barrier).toBe(1);
  });
});
