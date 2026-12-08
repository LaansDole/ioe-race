import { newId } from '@ioe-race/shared';
import type { Db } from './open';

export interface Teacher {
  id: string;
  name: string;
  passwordHash: string;
}

/** One local teacher account per install (spec section 2). */
export interface TeacherRepo {
  get(): Teacher | null;
  create(name: string, passwordHash: string): Teacher;
}

export function createTeacherRepo(db: Db): TeacherRepo {
  const select = db.prepare<[], Teacher>('SELECT id, name, password_hash AS passwordHash FROM teacher LIMIT 1');
  const insert = db.prepare('INSERT INTO teacher (id, name, password_hash) VALUES (?, ?, ?)');
  return {
    get: () => select.get() ?? null,
    create(name, passwordHash) {
      const teacher = { id: newId(), name, passwordHash };
      insert.run(teacher.id, teacher.name, teacher.passwordHash);
      return teacher;
    },
  };
}
