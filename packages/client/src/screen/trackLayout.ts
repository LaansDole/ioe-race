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

export interface TrackLayout {
  lanes: number;
  density: Density;
  gateLabels: number[];
  laneOf: Record<string, number>;
  /** Lanes handed out since the race view opened, kicked cars included. */
  slots: number;
}

/**
 * Lanes in join order. Pass the previous layout to keep the race steady: a car keeps its lane for as
 * long as the view is open, so a kick leaves a gap instead of moving and resizing every other car.
 */
export function trackLayout(
  players: readonly { id: string; carIndex: number }[],
  barrierCount: number,
  prev?: TrackLayout,
): TrackLayout {
  let slots = prev?.slots ?? 0;
  const laneOf = Object.fromEntries(
    [...players].sort((a, b) => a.carIndex - b.carIndex).map((p) => [p.id, prev?.laneOf[p.id] ?? slots++]),
  );
  return { lanes: laneCount(slots), density: density(slots), gateLabels: gateLabels(barrierCount), laneOf, slots };
}
