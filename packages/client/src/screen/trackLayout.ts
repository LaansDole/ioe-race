export type Density = 'name' | 'plate' | 'compact';

export const NAME_MAX_PLAYERS = 12;
export const PLATE_MAX_PLAYERS = 24;
export const MIN_LANES = 8;

/** DESIGN.md Density Step Rule: car + nickname, car + plate, compact car with roof number. */
export function density(playerCount: number): Density {
  if (playerCount <= NAME_MAX_PLAYERS) return 'name';
  if (playerCount <= PLATE_MAX_PLAYERS) return 'plate';
  return 'compact';
}

/** DESIGN.md Whole Lane Rule: lane height is trackHeight / max(playerCount, 8). */
export function laneCount(playerCount: number): number {
  return Math.max(playerCount, MIN_LANES);
}

export function gateLabelStep(barrierCount: number): 1 | 2 | 5 {
  if (barrierCount > 20) return 5;
  if (barrierCount > 12) return 2;
  return 1;
}

/** 1-based numbers of the gates whose label is printed above the track. */
export function gateLabels(barrierCount: number): number[] {
  const step = gateLabelStep(barrierCount);
  return Array.from({ length: barrierCount }, (_, i) => i + 1).filter((k) => k % step === 0);
}

/**
 * Car position in pitch units (1 pitch = trackWidth / (barrierCount + 1)).
 * x = k: past gate k, nose before gate k + 1; x = barrierCount: finished, nose on the chequer.
 */
export function carX(barrier: number, barrierCount: number): number {
  return Math.min(Math.max(0, Math.trunc(barrier)), barrierCount);
}

/** Lane per player in join order, packed with no gaps. */
export function assignLanes(players: readonly { id: string; carIndex: number }[]): Record<string, number> {
  return Object.fromEntries([...players].sort((a, b) => a.carIndex - b.carIndex).map((p, lane) => [p.id, lane]));
}

export interface TrackLayout {
  lanes: number;
  density: Density;
  gateLabels: number[];
  laneOf: Record<string, number>;
}

export function trackLayout(players: readonly { id: string; carIndex: number }[], barrierCount: number): TrackLayout {
  return {
    lanes: laneCount(players.length),
    density: density(players.length),
    gateLabels: gateLabels(barrierCount),
    laneOf: assignLanes(players),
  };
}
