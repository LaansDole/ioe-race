import { randomBytes } from 'node:crypto';

export interface AuthSessions {
  /** Returns a new sid for the teacher. */
  create(teacherId: string): string;
  /** The teacher id behind a sid, or null. */
  get(sid: string): string | null;
  destroy(sid: string): void;
}

/** A sid left unused this long is dead. */
export const AUTH_IDLE_TTL_MS = 12 * 60 * 60 * 1000;
/** A sid is dead this long after login, used or not. Also the cookie lifetime. */
export const AUTH_ABSOLUTE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// ponytail: in memory; a server restart logs the teacher out (plan deviation 10). Dead sids are
// dropped when they are next presented; a sweep only if sids ever pile up.
export function createAuthSessions(now: () => number = Date.now): AuthSessions {
  const bySid = new Map<string, { teacherId: string; createdAt: number; usedAt: number }>();
  return {
    create(teacherId) {
      const sid = randomBytes(32).toString('hex');
      bySid.set(sid, { teacherId, createdAt: now(), usedAt: now() });
      return sid;
    },
    get(sid) {
      const session = bySid.get(sid);
      if (!session) return null;
      const t = now();
      if (t - session.createdAt >= AUTH_ABSOLUTE_TTL_MS || t - session.usedAt >= AUTH_IDLE_TTL_MS) {
        bySid.delete(sid);
        return null;
      }
      session.usedAt = t;
      return session.teacherId;
    },
    destroy(sid) {
      bySid.delete(sid);
    },
  };
}
