import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countdownDigit, elapsedAt, raceRemainingMs, useClock, type ClockAnchor } from './useClock';

afterEach(() => vi.useRealTimers());

describe('clock maths', () => {
  it('extrapolates a running anchor and freezes a stopped one', () => {
    expect(elapsedAt({ raceElapsedMs: 5000, at: 1000, running: true }, 1750)).toBe(5750);
    expect(elapsedAt({ raceElapsedMs: 5000, at: 1000, running: false }, 9000)).toBe(5000);
  });

  it('never runs backwards when the client clock reads earlier than the anchor', () => {
    expect(elapsedAt({ raceElapsedMs: 5000, at: 2000, running: true }, 1500)).toBe(5000);
  });

  it('shows the race clock as time left of the limit, stopping at zero', () => {
    expect(raceRemainingMs(600, 0)).toBe(600_000);
    expect(raceRemainingMs(600, 599_500)).toBe(500);
    expect(raceRemainingMs(60, 61_000)).toBe(0);
  });

  it('splits the countdown evenly into 3, 2, 1 and holds 1 at the end', () => {
    expect([0, 999, 1000, 2000, 2999, 5000].map((t) => countdownDigit(3000, t))).toEqual([3, 3, 2, 1, 1, 1]);
  });
});

describe('useClock', () => {
  it('advances every 250 ms while running and holds while stopped', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const running: ClockAnchor = { raceElapsedMs: 0, at: 10_000, running: true };
    const { result, rerender } = renderHook(({ anchor }) => useClock(anchor), { initialProps: { anchor: running } });
    expect(result.current).toBe(0);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(1000);
    rerender({ anchor: { raceElapsedMs: 1200, at: Date.now(), running: false } });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current).toBe(1200);
  });
});
