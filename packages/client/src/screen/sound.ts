import type { SessionStatus } from '@ioe-race/shared';

export type Cue = 'count' | 'go' | 'firstFinish' | 'oneMinute' | 'raceEnd';

/** DESIGN.md Sound table. Notes play one after another, `gapMs` apart. */
export const CUES: Record<Cue, { wave: OscillatorType; hz: number[]; ms: number; gapMs: number }> = {
  count: { wave: 'square', hz: [440], ms: 120, gapMs: 0 },
  go: { wave: 'square', hz: [880], ms: 500, gapMs: 0 },
  firstFinish: { wave: 'triangle', hz: [660, 990], ms: 150, gapMs: 0 },
  oneMinute: { wave: 'triangle', hz: [440, 440], ms: 100, gapMs: 100 },
  raceEnd: { wave: 'triangle', hz: [523, 659, 784], ms: 180, gapMs: 0 },
};

export const PEAK_GAIN = 0.2;
export const SOUND_KEY = 'vedich.sound';
const ATTACK_S = 0.01;

export interface SoundDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  createContext(): AudioContext | null;
}

export interface Sound {
  readonly enabled: boolean;
  setEnabled(on: boolean): void;
  play(cue: Cue): void;
}

function browserDeps(): SoundDeps {
  return {
    storage: localStorage,
    createContext: () => {
      const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return Ctor ? new Ctor() : null;
    },
  };
}

export function createSound(deps: SoundDeps = browserDeps()): Sound {
  let ctx: AudioContext | null = null;
  let enabled = deps.storage.getItem(SOUND_KEY) === 'on';
  return {
    get enabled() {
      return enabled;
    },
    setEnabled(on) {
      enabled = on;
      deps.storage.setItem(SOUND_KEY, on ? 'on' : 'off');
      if (!on) return;
      // Called from the toggle's click handler: the user gesture browsers require for audio.
      ctx ??= deps.createContext();
      void ctx?.resume();
    },
    play(cue) {
      if (!enabled) return;
      ctx ??= deps.createContext();
      if (!ctx) return;
      // After a reload sound is still 'on' but nobody clicked the toggle: the context starts suspended.
      // Browsers grant resume() once the page has had any gesture.
      if (ctx.state === 'suspended') void ctx.resume();
      const { wave, hz, ms, gapMs } = CUES[cue];
      let t = ctx.currentTime;
      for (const frequency of hz) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(PEAK_GAIN, t + ATTACK_S);
        gain.gain.linearRampToValueAtTime(0, t + ms / 1000);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + ms / 1000);
        t += (ms + gapMs) / 1000;
      }
    },
  };
}

/** What the projector shows right now, reduced to what the cues depend on. */
export interface SoundFrame {
  status: SessionStatus | null;
  digit: 1 | 2 | 3 | null;
  /** "ĐUA!" is on screen. */
  go: boolean;
  finished: number;
  /** Race clock (time left); null before the session is known. */
  remainingMs: number | null;
}

/** Cues for the change from `prev` to `next`. Silent until the session is known, so opening mid-race plays nothing. */
export function soundCues(prev: SoundFrame, next: SoundFrame): Cue[] {
  if (prev.status === null) return [];
  const cues: Cue[] = [];
  if (next.digit !== null && next.digit !== prev.digit) cues.push('count');
  if (next.go && !prev.go) cues.push('go');
  if (prev.finished === 0 && next.finished > 0) cues.push('firstFinish');
  if (
    next.status === 'running' &&
    prev.remainingMs !== null &&
    next.remainingMs !== null &&
    prev.remainingMs > 60_000 &&
    next.remainingMs <= 60_000
  ) {
    cues.push('oneMinute');
  }
  if (next.status === 'ended' && prev.status !== 'ended') cues.push('raceEnd');
  return cues;
}
