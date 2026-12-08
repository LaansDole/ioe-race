export interface ClockSnapshot {
  elapsedMs: number;
  running: boolean;
}

/**
 * Race-clock milliseconds: 0 at the start of the race, frozen while paused.
 * A clock is created (and restored) paused; only start() makes it run.
 */
export class RaceClock {
  private baseMs: number;
  private resumedAt: number | null = null;

  constructor(
    private readonly now: () => number,
    elapsedMs = 0,
  ) {
    this.baseMs = elapsedMs;
  }

  get running(): boolean {
    return this.resumedAt !== null;
  }

  elapsed(): number {
    return this.resumedAt === null ? this.baseMs : this.baseMs + (this.now() - this.resumedAt);
  }

  start(): void {
    if (this.resumedAt === null) this.resumedAt = this.now();
  }

  pause(): void {
    if (this.resumedAt === null) return;
    this.baseMs = this.elapsed();
    this.resumedAt = null;
  }

  toJSON(): ClockSnapshot {
    return { elapsedMs: this.elapsed(), running: this.running };
  }
}
