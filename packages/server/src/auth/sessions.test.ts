import { describe, expect, it } from 'vitest';
import { createAuthSessions } from './sessions';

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
});
