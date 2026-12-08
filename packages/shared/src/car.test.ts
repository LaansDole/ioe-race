import { describe, expect, it } from 'vitest';
import { CAR_BODIES, CAR_LIVERIES, carIdentity } from './car';

describe('carIdentity', () => {
  it('gives the first car number 01, the first body and a solid livery', () => {
    expect(carIdentity(0)).toEqual({ number: '01', body: 'vermilion', livery: 'solid' });
  });

  it('cycles bodies every 8 cars and liveries every 8 cars', () => {
    expect(carIdentity(7)).toEqual({ number: '08', body: 'graphite', livery: 'solid' });
    expect(carIdentity(8)).toEqual({ number: '09', body: 'vermilion', livery: 'centre' });
    expect(carIdentity(39)).toEqual({ number: '40', body: 'graphite', livery: 'sash' });
  });

  it('gives 40 distinct body and livery pairs, then repeats looks but never numbers', () => {
    const looks = new Set(
      Array.from({ length: 40 }, (_, i) => `${carIdentity(i).body}/${carIdentity(i).livery}`),
    );
    expect(looks.size).toBe(CAR_BODIES.length * CAR_LIVERIES.length);
    expect(carIdentity(40)).toEqual({ number: '41', body: 'vermilion', livery: 'solid' });
  });
});
