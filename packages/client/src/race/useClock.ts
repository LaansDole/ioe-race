import { useEffect, useState } from 'react';
import type { SessionStatus } from '@ioe-race/shared';

export const CLOCK_TICK_MS = 250;

/**
 * Client time for anchors and extrapolation. Monotonic: a laptop that syncs or changes its wall
 * clock mid-race must not move the race clock. Only differences of two readings mean anything.
 */
export const clockNow = (): number => performance.now();

/** The last race-clock value the server sent and the client time it arrived. */
export interface ClockAnchor {
  raceElapsedMs: number;
  /** clockNow() when the server value arrived. */
  at: number;
  /** false in the lobby, during the countdown, while paused and after the end: the clock is frozen. */
  running: boolean;
}

export function anchorFrom(raceElapsedMs: number, status: SessionStatus, at: number): ClockAnchor {
  return { raceElapsedMs, at, running: status === 'running' };
}

/** Race-clock ms at client time `now`, extrapolated from the anchor; frozen when not running. */
export function elapsedAt(anchor: ClockAnchor, now: number): number {
  return anchor.running ? anchor.raceElapsedMs + Math.max(0, now - anchor.at) : anchor.raceElapsedMs;
}

/** What every race clock displays: time left of the race limit, never below zero. */
export function raceRemainingMs(raceLimitS: number, elapsedMs: number): number {
  return Math.max(0, raceLimitS * 1000 - elapsedMs);
}

/** 3, 2, 1 split evenly over `ms`; `sinceMs` is the time since the countdown event arrived. */
export function countdownDigit(ms: number, sinceMs: number): 1 | 2 | 3 {
  const step = ms / 3;
  return (3 - Math.min(2, Math.floor(Math.max(0, sinceMs) / step))) as 1 | 2 | 3;
}

/** clockNow(), re-read every 250 ms while `active`. */
export function useNow(active = true): number {
  const [now, setNow] = useState(clockNow);
  useEffect(() => {
    if (!active) return;
    setNow(clockNow());
    const id = setInterval(() => setNow(clockNow()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Race-clock ms, recomputed from the server anchor every 250 ms while the race runs. */
export function useClock(anchor: ClockAnchor | null): number {
  const now = useNow(anchor?.running ?? false);
  return anchor ? elapsedAt(anchor, now) : 0;
}
