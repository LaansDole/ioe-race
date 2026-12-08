import { describe, expect, it } from 'vitest';
import { addPlayer, createRace, currentQuestion, startRace, submitAnswer, tick, type EngineEvent } from './engine';
import { compareStanding, rank, rankStandings, toProgress, totalTimeMs } from './ranking';
import { computeResults, type AttemptRecord } from './results';
import { correctAnswer, makeQuiz, seededRng, wrongAnswer } from './testing/fixtures';

const s = (barrier: number, penalties: number, reachedAtMs: number, carIndex: number) => ({
  barrier,
  penalties,
  reachedAtMs,
  carIndex,
});

describe('compareStanding', () => {
  it('ranks more barriers passed first', () => {
    expect(compareStanding(s(3, 9, 99_000, 1), s(2, 0, 1_000, 0))).toBeLessThan(0);
  });

  it('then fewer penalties', () => {
    expect(compareStanding(s(3, 1, 99_000, 1), s(3, 2, 1_000, 0))).toBeLessThan(0);
  });

  it('then earlier arrival at the current barrier', () => {
    expect(compareStanding(s(3, 1, 5_000, 1), s(3, 1, 5_001, 0))).toBeLessThan(0);
  });

  it('then join order, so the order is total and stable', () => {
    expect(compareStanding(s(0, 0, 0, 0), s(0, 0, 0, 1))).toBeLessThan(0);
    const ranked = rankStandings([s(0, 0, 0, 2), s(1, 0, 9, 1), s(0, 0, 0, 0)]);
    expect(ranked.map((r) => [r.rank, r.carIndex])).toEqual([
      [1, 1],
      [2, 0],
      [3, 2],
    ]);
  });
});

describe('totalTimeMs', () => {
  it('adds the penalty seconds to the finish time and is null for an unfinished player', () => {
    expect(totalTimeMs(35_000, 2, 5)).toBe(45_000);
    expect(totalTimeMs(35_000, 0, 5)).toBe(35_000);
    expect(totalTimeMs(null, 3, 5)).toBeNull();
  });
});

describe('computeResults', () => {
  it('from the attempt log equals the engine ranking after a simulated race', () => {
    const rng = seededRng(2026);
    const state = createRace(makeQuiz(6, 1, { raceLimitS: 120, penaltyS: 7 }));
    const ids = Array.from({ length: 12 }, (_, i) => `p${i}`);
    ids.forEach((id) => addPlayer(state, id, `Bạn ${id}`, 0));
    const log: AttemptRecord[] = [];
    const record = (events: EngineEvent[]) => {
      for (const e of events) {
        if (e.kind === 'result') {
          log.push({ playerId: e.playerId, barrierIndex: e.barrierIndex, correct: e.correct, atMs: e.atMs });
        }
      }
    };
    record(startRace(state, 0));
    for (let now = 700; state.status === 'running'; now += 700) {
      record(tick(state, now, rng));
      for (const id of ids) {
        if (state.status !== 'running') break;
        const cur = currentQuestion(state, id);
        if (!cur || rng() < 0.5) continue; // sometimes the player is still thinking
        const input = rng() < 0.65 ? correctAnswer(cur.question) : wrongAnswer(cur.question);
        const r = submitAnswer(state, id, cur.question.id, input, now, rng);
        if (r.ok) record(r.events);
      }
    }
    const players = ids.map((id) => ({ id, nickname: `Bạn ${id}`, carIndex: state.players[id].carIndex }));
    const fromLog = computeResults(players, log, state.barrierCount, state.settings.penaltyS);
    expect(fromLog).toEqual(rank(state));
    expect(fromLog.map((r) => r.rank)).toEqual(ids.map((_, i) => i + 1));
    expect(fromLog.some((r) => r.penalties > 0)).toBe(true);
    expect(fromLog[0].barrier).toBeGreaterThanOrEqual(fromLog[11].barrier);
  });

  it('gives an unfinished player a null finish and total time, and a player with no attempts zeroes', () => {
    const players = [
      { id: 'a', nickname: 'An', carIndex: 0 },
      { id: 'b', nickname: 'Bình', carIndex: 1 },
    ];
    const log: AttemptRecord[] = [
      { playerId: 'a', barrierIndex: 0, correct: false, atMs: 2_000 },
      { playerId: 'a', barrierIndex: 0, correct: true, atMs: 6_000 },
    ];
    expect(computeResults(players, log, 5, 5)).toEqual([
      {
        rank: 1,
        playerId: 'a',
        nickname: 'An',
        carIndex: 0,
        number: '01',
        barrier: 1,
        penalties: 1,
        points: 90,
        finishMs: null,
        totalTimeMs: null,
      },
      {
        rank: 2,
        playerId: 'b',
        nickname: 'Bình',
        carIndex: 1,
        number: '02',
        barrier: 0,
        penalties: 0,
        points: 0,
        finishMs: null,
        totalTimeMs: null,
      },
    ]);
  });
});

describe('toProgress', () => {
  it('projects a player to the wire shape without any question data', () => {
    const state = createRace(makeQuiz());
    addPlayer(state, 'p1', 'Ánh', 0);
    startRace(state, 0);
    expect(toProgress(state, 'p1', true)).toEqual({
      id: 'p1',
      nickname: 'Ánh',
      carIndex: 0,
      connected: true,
      barrier: 0,
      penalties: 0,
      points: 0,
      reachedAtMs: 0,
      finishMs: null,
    });
  });
});
