import { describe, expect, it } from 'vitest';
import { assignLanes, carX, density, gateLabels, laneCount, trackLayout } from './trackLayout';

describe('trackLayout', () => {
  it('steps density at 12 and 24 players', () => {
    expect([1, 12, 13, 24, 25, 40, 50].map(density)).toEqual(['name', 'name', 'plate', 'plate', 'compact', 'compact', 'compact']);
  });

  it('never uses fewer than 8 lanes', () => {
    expect([laneCount(3), laneCount(8), laneCount(38)]).toEqual([8, 8, 38]);
  });

  it('thins gate numbers to every second above 12 barriers and every fifth above 20', () => {
    expect(gateLabels(12)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(gateLabels(13)).toEqual([2, 4, 6, 8, 10, 12]);
    expect(gateLabels(20)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
    expect(gateLabels(21)).toEqual([5, 10, 15, 20]);
    expect(gateLabels(30)).toEqual([5, 10, 15, 20, 25, 30]);
  });

  it('puts cars at whole pitch units, clamped to the track', () => {
    const xs = [0, 3, 10, 11, -1].map((b) => carX(b, 10));
    expect(xs).toEqual([0, 3, 10, 10, 0]);
    expect(xs.every(Number.isInteger)).toBe(true);
  });

  it('assigns lanes in join order with no gaps after a kick', () => {
    expect(assignLanes([{ id: 'c', carIndex: 5 }, { id: 'a', carIndex: 0 }, { id: 'b', carIndex: 2 }])).toEqual({ a: 0, b: 1, c: 2 });
  });

  it('combines lanes, density and gate labels for a session', () => {
    const players = Array.from({ length: 14 }, (_, i) => ({ id: `p${i + 1}`, carIndex: i }));
    const layout = trackLayout(players, 22);
    expect([layout.lanes, layout.density]).toEqual([14, 'plate']);
    expect(layout.gateLabels).toEqual([5, 10, 15, 20]);
    expect(layout.laneOf.p14).toBe(13);
  });
});
