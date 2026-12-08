const pad = (n: number) => String(n).padStart(2, '0');

/** Race clock `mm:ss`, floored, never negative. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** Finish or total time `mm:ss.d` (tenths, floored); `—` when the player has no time. */
export function formatTime(ms: number | null): string {
  if (ms === null) return '—';
  const tenths = Math.max(0, Math.floor(ms / 100));
  return `${pad(Math.floor(tenths / 600))}:${pad(Math.floor(tenths / 10) % 60)}.${tenths % 10}`;
}
