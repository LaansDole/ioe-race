import { useEffect, useState } from 'react';
import type { SessionStatus } from '@ioe-race/shared';

export const CLOCK_TICK_MS = 250;

/** The last race-clock value the server sent and the client time it arrived. */
export interface ClockAnchor {
  raceElapsedMs: number;
  /** Client Date.now() when the server value arrived. */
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

/** Client Date.now(), re-read every 250 ms while `active`. */
export function useNow(active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Race-clock ms, recomputed from the server anchor every 250 ms while the race runs. */
export function useClock(anchor: ClockAnchor | null): number {
  const now = useNow(anchor?.running ?? false);
  return anchor ? elapsedAt(anchor, now) : 0;
}
