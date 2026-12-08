import { carIdentity } from './car';
import { POINTS_FLOOR, POINTS_PER_BARRIER, POINTS_WRONG_STEP } from './engine';
import { compareStanding, totalTimeMs } from './ranking';
import type { ResultRow } from './types';

export interface AttemptRecord {
  playerId: string;
  barrierIndex: number;
  correct: boolean;
  /** Race-clock ms of the attempt. */
  atMs: number;
}

/**
 * Rebuild the results table from the attempt log alone. `attempts` must be in
 * the order they happened (the attempt table's primary key order).
 * Players with no attempts appear with zeroes. Kicked players must be left out
 * of `players` by the caller.
 */
export function computeResults(
  players: readonly { id: string; nickname: string; carIndex: number }[],
  attempts: readonly AttemptRecord[],
  barrierCount: number,
  penaltyS: number,
): ResultRow[] {
  const rows = players.map((p) => {
    let barrier = 0;
    let penalties = 0;
    let wrongAtBarrier = 0;
    let points = 0;
    let reachedAtMs = 0;
    for (const a of attempts) {
      if (a.playerId !== p.id) continue;
      if (a.correct) {
        points += Math.max(POINTS_FLOOR, POINTS_PER_BARRIER - POINTS_WRONG_STEP * wrongAtBarrier);
        barrier += 1;
        wrongAtBarrier = 0;
        reachedAtMs = a.atMs;
      } else {
        penalties += 1;
        wrongAtBarrier += 1;
      }
    }
    const finishMs = barrier >= barrierCount ? reachedAtMs : null;
    return { p, barrier, penalties, points, reachedAtMs, finishMs, carIndex: p.carIndex };
  });
  return rows.sort(compareStanding).map((r, i) => ({
    rank: i + 1,
    playerId: r.p.id,
    nickname: r.p.nickname,
    carIndex: r.p.carIndex,
    number: carIdentity(r.p.carIndex).number,
    barrier: r.barrier,
    penalties: r.penalties,
    points: r.points,
    finishMs: r.finishMs,
    totalTimeMs: totalTimeMs(r.finishMs, r.penalties, penaltyS),
  }));
}
