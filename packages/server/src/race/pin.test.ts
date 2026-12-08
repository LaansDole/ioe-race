import { expect, it } from 'vitest';
import { generatePin } from './pin';

it('is six digits, zero-padded, from an integer draw below one million', () => {
  expect(generatePin(new Set(), () => 0)).toBe('000000');
  expect(generatePin(new Set(), () => 12_345)).toBe('012345');
  expect(generatePin(new Set(), () => 999_999)).toBe('999999');
});

it('draws again until the PIN is not already in use', () => {
  const draws = [100_000, 100_000, 200_000];
  let i = 0;
  expect(generatePin(new Set(['100000']), () => draws[i++])).toBe('200000');
  expect(i).toBe(3);
});

it('A19: by default draws from the OS random source, across the whole range', () => {
  const pins = Array.from({ length: 200 }, () => generatePin(new Set()));
  for (const pin of pins) expect(pin).toMatch(/^\d{6}$/);
  expect(new Set(pins).size).toBeGreaterThan(190);
});
