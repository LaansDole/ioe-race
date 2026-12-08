import { describe, expect, it, vi } from 'vitest';
import { createSound, soundCues, type SoundFrame } from './sound';

interface FakeOsc {
  type: string;
  hz: number;
  start: number;
  stop: number;
}

function fakeAudio() {
  const oscs: FakeOsc[] = [];
  const gains: number[] = [];
  const ctx = {
    currentTime: 0,
    state: 'running' as AudioContextState,
    destination: {},
    resume: vi.fn(async () => undefined),
    createOscillator() {
      const osc: FakeOsc = { type: '', hz: 0, start: -1, stop: -1 };
      oscs.push(osc);
      return {
        set type(v: string) {
          osc.type = v;
        },
        frequency: {
          set value(v: number) {
            osc.hz = v;
          },
        },
        connect: (node: unknown) => node,
        start: (t: number) => {
          osc.start = t;
        },
        stop: (t: number) => {
          osc.stop = t;
        },
      };
    },
    createGain() {
      return {
        gain: {
          setValueAtTime: (v: number) => {
            gains.push(v);
          },
          linearRampToValueAtTime: (v: number) => {
            gains.push(v);
          },
        },
        connect: (node: unknown) => node,
      };
    },
  } as unknown as AudioContext;
  return { ctx, oscs, gains, createContext: vi.fn(() => ctx) };
}

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('createSound', () => {
  it('is muted by default and creates no audio context while muted', () => {
    const audio = fakeAudio();
    const sound = createSound({ storage: memoryStorage(), createContext: audio.createContext });
    expect(sound.enabled).toBe(false);
    sound.play('go');
    expect(audio.createContext).not.toHaveBeenCalled();
    expect(audio.oscs).toHaveLength(0);
  });

  it('persists the toggle in vedich.sound and resumes audio on the enabling gesture', () => {
    const storage = memoryStorage();
    const audio = fakeAudio();
    const sound = createSound({ storage, createContext: audio.createContext });
    sound.setEnabled(true);
    expect(storage.getItem('vedich.sound')).toBe('on');
    expect(audio.ctx.resume).toHaveBeenCalled();
    expect(createSound({ storage, createContext: audio.createContext }).enabled).toBe(true);
    sound.setEnabled(false);
    expect(storage.getItem('vedich.sound')).toBe('off');
    expect(createSound({ storage, createContext: audio.createContext }).enabled).toBe(false);
  });

  it('resumes a suspended context when a cue plays: after a reload sound is on but no toggle was clicked (B11)', () => {
    const audio = fakeAudio();
    const storage = memoryStorage();
    storage.setItem('vedich.sound', 'on');
    const sound = createSound({ storage, createContext: audio.createContext });
    (audio.ctx as { state: AudioContextState }).state = 'suspended';
    sound.play('count');
    expect(audio.ctx.resume).toHaveBeenCalledTimes(1);
    (audio.ctx as { state: AudioContextState }).state = 'running';
    sound.play('count');
    expect(audio.ctx.resume).toHaveBeenCalledTimes(1);
  });

  it('plays each cue as in the DESIGN.md sound table with peak gain at most 0.2', () => {
    const audio = fakeAudio();
    const sound = createSound({ storage: memoryStorage(), createContext: audio.createContext });
    sound.setEnabled(true);
    const heard: Record<string, [number, number][]> = {};
    for (const cue of ['count', 'go', 'firstFinish', 'oneMinute', 'raceEnd'] as const) {
      audio.oscs.length = 0;
      sound.play(cue);
      heard[cue] = audio.oscs.map((o) => [o.hz, Math.round((o.stop - o.start) * 1000)]);
    }
    expect(heard).toEqual({
      count: [[440, 120]],
      go: [[880, 500]],
      firstFinish: [[660, 150], [990, 150]],
      oneMinute: [[440, 100], [440, 100]],
      raceEnd: [[523, 180], [659, 180], [784, 180]],
    });
    expect(Math.max(...audio.gains)).toBeLessThanOrEqual(0.2);
  });
});

describe('soundCues', () => {
  const frame = (over: Partial<SoundFrame> = {}): SoundFrame => ({
    status: 'lobby',
    digit: null,
    go: false,
    finished: 0,
    remainingMs: 600_000,
    ...over,
  });

  it('fires count per digit, go once, first finish once, one minute left once and race end once', () => {
    const frames = [
      frame(),
      frame({ status: 'countdown', digit: 3 }),
      frame({ status: 'countdown', digit: 3 }),
      frame({ status: 'countdown', digit: 2 }),
      frame({ status: 'countdown', digit: 1 }),
      frame({ status: 'running', go: true }),
      frame({ status: 'running', remainingMs: 300_000 }),
      frame({ status: 'running', finished: 1, remainingMs: 60_500 }),
      frame({ status: 'running', finished: 2, remainingMs: 59_750 }),
      frame({ status: 'running', finished: 2, remainingMs: 59_500 }),
      frame({ status: 'ended', finished: 2, remainingMs: 0 }),
    ];
    const cues = frames.slice(1).map((next, i) => soundCues(frames[i], next));
    expect(cues).toEqual([['count'], [], ['count'], ['count'], ['go'], [], ['firstFinish'], ['oneMinute'], [], ['raceEnd']]);
  });

  it('stays silent on the first frame and for a screen opened mid-race or after the end', () => {
    const unknown = frame({ status: null, remainingMs: null });
    expect(soundCues(unknown, frame({ status: 'running', finished: 5, remainingMs: 30_000 }))).toEqual([]);
    expect(soundCues(unknown, frame({ status: 'ended', finished: 5, remainingMs: 0 }))).toEqual([]);
  });
});
