import { describe, expect, it } from 'vitest';
import { openDb } from './open';
import { createTeacherRepo } from './teacherRepo';

describe('teacherRepo', () => {
  it('has no teacher on a fresh database, then returns the one created', () => {
    const repo = createTeacherRepo(openDb(':memory:'));
    expect(repo.get()).toBeNull();
    const created = repo.create('Cô Lan', 'scrypt$hash');
    expect(created).toEqual({ id: expect.stringMatching(/^[0-9a-f]{16}$/), name: 'Cô Lan', passwordHash: 'scrypt$hash' });
    expect(repo.get()).toEqual(created);
  });
});
