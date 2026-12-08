import { expect, it } from 'vitest';
import { generatePin } from './pin';

it('is six digits, zero-padded', () => {
  expect(generatePin(new Set(), () => 0)).toBe('000000');
  expect(generatePin(new Set(), () => 0.0123456)).toBe('012345');
  expect(generatePin(new Set(), () => 0.9999999)).toBe('999999');
});

it('draws again until the PIN is not already in use', () => {
  const draws = [0.1, 0.1, 0.2];
  let i = 0;
  expect(generatePin(new Set(['100000']), () => draws[i++])).toBe('200000');
  expect(i).toBe(3);
});
