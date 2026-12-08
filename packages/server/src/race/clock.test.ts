import { expect, it } from 'vitest';
import { RaceClock } from './clock';

let t = 0;
const now = () => t;

it('starts paused at 0 and counts wall time only while running', () => {
  t = 1_000;
  const clock = new RaceClock(now);
  expect(clock.elapsed()).toBe(0);
  expect(clock.running).toBe(false);
  t = 2_000;
  expect(clock.elapsed()).toBe(0);
  clock.start();
  t = 2_500;
  expect(clock.elapsed()).toBe(500);
  expect(clock.running).toBe(true);
});

it('freezes while paused and resumes from the same time; start and pause are idempotent', () => {
  t = 0;
  const clock = new RaceClock(now);
  clock.start();
  t = 1_000;
  clock.pause();
  clock.pause();
  t = 61_000;
  expect(clock.elapsed()).toBe(1_000);
  clock.start();
  t = 61_500;
  clock.start();
  t = 62_000;
  expect(clock.elapsed()).toBe(2_000);
});

it('serialises to its elapsed time and restores paused from it', () => {
  t = 0;
  const clock = new RaceClock(now);
  clock.start();
  t = 4_200;
  expect(clock.toJSON()).toEqual({ elapsedMs: 4_200, running: true });
  const restored = new RaceClock(now, clock.toJSON().elapsedMs);
  t = 9_999;
  expect(restored.elapsed()).toBe(4_200);
  expect(restored.running).toBe(false);
});
