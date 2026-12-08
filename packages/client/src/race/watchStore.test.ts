import { describe, expect, it } from 'vitest';
import type { PlayerProgress, SessionStatus } from '@ioe-race/shared';
import { progress, publicPlayer, resultRow, sessionInfo } from '../test/raceFixtures';
import { elapsedAt } from './useClock';
import { finishedCount, initialWatchState, podium, standings, watchReducer, type WatchAction } from './watchStore';

const snap = (status: SessionStatus, players: PlayerProgress[], raceElapsedMs = 0): WatchAction => ({
  type: 'snapshot',
  msg: { session: sessionInfo({ status, raceElapsedMs }), players },
  at: 1000,
});

describe('watchReducer', () => {
  it('loads session, players and a running clock from a snapshot', () => {
    const s = watchReducer(initialWatchState, snap('running', [progress(0), progress(1)], 30_000));
    expect(s.session?.status).toBe('running');
    expect(Object.keys(s.players)).toEqual(['p1', 'p2']);
    expect(elapsedAt(s.clock!, 2000)).toBe(31_000);
  });

  it('treats lobby as the player list: new players at zero, known keep progress, absent ones dropped', () => {
    const s0 = watchReducer(initialWatchState, snap('running', [progress(0, { barrier: 4 }), progress(1, { barrier: 2 })]));
    const s1 = watchReducer(s0, {
      type: 'lobby',
      msg: { players: [publicPlayer(0, 'Người 1', { connected: false }), publicPlayer(2)] },
    });
    expect(Object.keys(s1.players).sort()).toEqual(['p1', 'p3']);
    expect(s1.players.p1).toMatchObject({ barrier: 4, connected: false });
    expect(s1.players.p3).toMatchObject({ barrier: 0, penalties: 0, points: 0, finishMs: null });
  });

  it('replaces one row on progress and sorts standings by barrier, penalties, arrival, join order', () => {
    let s = watchReducer(initialWatchState, snap('running', [progress(0), progress(1), progress(2)]));
    s = watchReducer(s, { type: 'progress', msg: progress(2, { barrier: 3, penalties: 1, reachedAtMs: 40_000 }) });
    s = watchReducer(s, { type: 'progress', msg: progress(1, { barrier: 3, reachedAtMs: 50_000 }) });
    s = watchReducer(s, { type: 'progress', msg: progress(0, { barrier: 3, reachedAtMs: 45_000 }) });
    expect(standings(s).map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('records goAt when the countdown turns into running, not when a pause resumes', () => {
    let s = watchReducer(initialWatchState, snap('lobby', [progress(0)]));
    s = watchReducer(s, { type: 'countdown', msg: { ms: 3000 }, at: 2000 });
    expect(s.session?.status).toBe('countdown');
    expect(s.countdown).toEqual({ ms: 3000, at: 2000 });
    s = watchReducer(s, { type: 'state', msg: { status: 'running', raceElapsedMs: 0 }, at: 5000 });
    expect(s.goAt).toBe(5000);
    s = watchReducer(s, { type: 'state', msg: { status: 'paused', raceElapsedMs: 9000 }, at: 14_000 });
    s = watchReducer(s, { type: 'state', msg: { status: 'running', raceElapsedMs: 9000 }, at: 20_000 });
    expect(s.goAt).toBe(5000);
  });

  it('freezes the clock while paused', () => {
    let s = watchReducer(initialWatchState, snap('running', [progress(0)], 10_000));
    s = watchReducer(s, { type: 'state', msg: { status: 'paused', raceElapsedMs: 12_000 }, at: 3000 });
    expect(elapsedAt(s.clock!, 99_000)).toBe(12_000);
  });

  it('stores raceEnd results; the podium uses them, or the live standings when there are none', () => {
    const players = [progress(0, { barrier: 2 }), progress(1, { barrier: 5 }), progress(2, { barrier: 4 }), progress(3, { barrier: 1 })];
    const live = watchReducer(initialWatchState, snap('ended', players));
    expect(podium(live).map((e) => e.carIndex)).toEqual([1, 2, 0]);
    const ended = watchReducer(live, {
      type: 'raceEnd',
      msg: { results: [resultRow(1, 3), resultRow(2, 0), resultRow(3, 1), resultRow(4, 2)] },
    });
    expect(ended.session?.status).toBe('ended');
    expect(podium(ended)).toEqual([
      { rank: 1, carIndex: 3, nickname: 'Người 4' },
      { rank: 2, carIndex: 0, nickname: 'Người 1' },
      { rank: 3, carIndex: 1, nickname: 'Người 2' },
    ]);
  });

  it('counts finished players', () => {
    const s = watchReducer(
      initialWatchState,
      snap('running', [progress(0, { finishMs: 80_000 }), progress(1), progress(2, { finishMs: 90_000 })]),
    );
    expect(finishedCount(s)).toBe(2);
  });

  it('a snapshot taken mid-countdown seeds the countdown from the time left (B13)', () => {
    const s = watchReducer(initialWatchState, {
      type: 'snapshot',
      msg: { session: sessionInfo({ status: 'countdown' }), players: [progress(0)], countdown: { ms: 3000, remainingMs: 1200 } },
      at: 10_000,
    });
    // 1800 ms of the 3000 already ran: the digit maths sees a countdown that began at 8200.
    expect(s.countdown).toEqual({ ms: 3000, at: 8200 });
    expect(watchReducer(initialWatchState, snap('running', [])).countdown).toBeNull();
  });

  it('going offline freezes the race clock where it was; the next snapshot restarts it (B12)', () => {
    const s0 = watchReducer(initialWatchState, snap('running', [progress(0)], 30_000));
    const s1 = watchReducer(s0, { type: 'offline', at: 3000 });
    expect(elapsedAt(s1.clock!, 3000)).toBe(32_000);
    expect(elapsedAt(s1.clock!, 60_000)).toBe(32_000);
    expect(s1.session?.status).toBe('running');
    const s2 = watchReducer(s1, { ...snap('running', [progress(0)], 45_000), at: 20_000 } as WatchAction);
    expect(elapsedAt(s2.clock!, 21_000)).toBe(46_000);
  });
});
