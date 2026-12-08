import { carIdentity } from './car';
import type { RaceState } from './engine';
import type { PlayerProgress, ResultRow } from './types';

export interface Standing {
  barrier: number;
  penalties: number;
  reachedAtMs: number;
  carIndex: number;
}

/** Negative when `a` ranks ahead of `b`. Total order: carIndex is unique per session. */
export function compareStanding(a: Standing, b: Standing): number {
  return (
    b.barrier - a.barrier ||
    a.penalties - b.penalties ||
    a.reachedAtMs - b.reachedAtMs ||
    a.carIndex - b.carIndex
  );
}

export function rankStandings<T extends Standing>(items: readonly T[]): (T & { rank: number })[] {
  return [...items].sort(compareStanding).map((item, i) => ({ ...item, rank: i + 1 }));
}

export function totalTimeMs(finishMs: number | null, penalties: number, penaltyS: number): number | null {
  return finishMs === null ? null : finishMs + penalties * penaltyS * 1000;
}

export function toProgress(state: RaceState, playerId: string, connected: boolean): PlayerProgress {
  const p = state.players[playerId];
  return {
    id: p.id,
    nickname: p.nickname,
    carIndex: p.carIndex,
    connected,
    barrier: p.barrier,
    penalties: p.penalties,
    points: p.points,
    reachedAtMs: p.reachedAtMs,
    finishMs: p.finishMs,
  };
}

/** Final or live ranking straight from engine state. */
export function rank(state: RaceState): ResultRow[] {
  const standings = state.order.map((id) => state.players[id]);
  return [...standings].sort(compareStanding).map((p, i) => ({
    rank: i + 1,
    playerId: p.id,
    nickname: p.nickname,
    carIndex: p.carIndex,
    number: carIdentity(p.carIndex).number,
    barrier: p.barrier,
    penalties: p.penalties,
    points: p.points,
    finishMs: p.finishMs,
    totalTimeMs: totalTimeMs(p.finishMs, p.penalties, state.settings.penaltyS),
  }));
}
