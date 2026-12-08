/** Body colour names; order matches DESIGN.md "Car & Track Art Direction". */
export const CAR_BODIES = [
  'vermilion',
  'sky',
  'lime',
  'blue',
  'amber',
  'green',
  'pink',
  'graphite',
] as const;

export const CAR_LIVERIES = ['solid', 'centre', 'twin', 'split', 'sash'] as const;

export type CarBody = (typeof CAR_BODIES)[number];
export type CarLivery = (typeof CAR_LIVERIES)[number];

export interface CarIdentity {
  /** Two-digit plate number, the identifier of record. */
  number: string;
  body: CarBody;
  livery: CarLivery;
}

/** carIndex is the 0-based join order within a session. */
export function carIdentity(carIndex: number): CarIdentity {
  return {
    number: String(carIndex + 1).padStart(2, '0'),
    body: CAR_BODIES[carIndex % CAR_BODIES.length],
    livery: CAR_LIVERIES[Math.floor(carIndex / CAR_BODIES.length) % CAR_LIVERIES.length],
  };
}
