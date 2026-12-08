import { randomBytes } from 'node:crypto';

export interface AuthSessions {
  /** Returns a new sid for the teacher. */
  create(teacherId: string): string;
  /** The teacher id behind a sid, or null. */
  get(sid: string): string | null;
  destroy(sid: string): void;
}

// ponytail: in memory and without expiry; a server restart logs the teacher out (plan deviation 10).
export function createAuthSessions(): AuthSessions {
  const teacherBySid = new Map<string, string>();
  return {
    create(teacherId) {
      const sid = randomBytes(32).toString('hex');
      teacherBySid.set(sid, teacherId);
      return sid;
    },
    get: (sid) => teacherBySid.get(sid) ?? null,
    destroy(sid) {
      teacherBySid.delete(sid);
    },
  };
}
