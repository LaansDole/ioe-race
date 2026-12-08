import { describe, expect, it } from 'vitest';
import { AUTH_ABSOLUTE_TTL_MS, AUTH_IDLE_TTL_MS, createAuthSessions } from './sessions';

describe('auth sessions', () => {
  it('creates a 64-hex sid that maps to the teacher until destroyed', () => {
    const sessions = createAuthSessions();
    const sid = sessions.create('t1');
    expect(sid).toMatch(/^[0-9a-f]{64}$/);
    expect(sessions.get(sid)).toBe('t1');
    sessions.destroy(sid);
    expect(sessions.get(sid)).toBeNull();
  });

  it('returns null for unknown sids and keeps sessions independent', () => {
    const sessions = createAuthSessions();
    const laptop = sessions.create('t1');
    const tablet = sessions.create('t1');
    expect(laptop).not.toBe(tablet);
    sessions.destroy(laptop);
    expect(sessions.get(tablet)).toBe('t1');
    expect(sessions.get('nope')).toBeNull();
  });
  it('A10: a sid dies after 12 h without use, and after 7 days however much it is used', () => {
    let now = 1_700_000_000_000;
    const sessions = createAuthSessions(() => now);
    const HOUR = 3_600_000;
    const idle = sessions.create('t1');
    now += 12 * HOUR - 1;
    expect(sessions.get(idle)).toBe('t1'); // use refreshes the idle window
    now += 12 * HOUR - 1;
    expect(sessions.get(idle)).toBe('t1');
    now += 12 * HOUR;
    expect(sessions.get(idle)).toBeNull();
    expect(sessions.get(idle)).toBeNull();

    const busy = sessions.create('t1');
    const other = sessions.create('t1');
    for (let h = 0; h < 7 * 24 - 6; h += 6) {
      now += 6 * HOUR;
      expect(sessions.get(busy), `hour ${h}`).toBe('t1');
    }
    now += 6 * HOUR; // 7 days since create
    expect(sessions.get(busy)).toBeNull();
    expect(sessions.get(other)).toBeNull();
    expect(AUTH_IDLE_TTL_MS).toBe(12 * HOUR);
    expect(AUTH_ABSOLUTE_TTL_MS).toBe(7 * 24 * HOUR);
  });
});
