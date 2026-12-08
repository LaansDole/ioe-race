import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb } from './open';

describe('openDb', () => {
  it('creates every table of the schema and sets user_version to 1', () => {
    const db = openDb(':memory:');
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .pluck()
      .all();
    expect(tables).toEqual(['attempt', 'player', 'question', 'quiz', 'session', 'teacher']);
    expect(db.pragma('user_version', { simple: true })).toBe(1);
    db.close();
  });

  it('reopening a file database keeps its data, skips the migration and uses WAL', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vedich-db-'));
    try {
      const path = join(dir, 'race.db');
      const first = openDb(path);
      first.prepare('INSERT INTO teacher (id, name, password_hash) VALUES (?, ?, ?)').run('t1', 'Cô Lan', 'x');
      first.close();
      const second = openDb(path);
      expect(second.pragma('journal_mode', { simple: true })).toBe('wal');
      expect(second.prepare('SELECT name FROM teacher').pluck().get()).toBe('Cô Lan');
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('enforces foreign keys: deleting a quiz cascades to questions and nulls session.quiz_id', () => {
    const db = openDb(':memory:');
    db.prepare("INSERT INTO quiz VALUES ('qz', 'Ôn tập', '{}', 1, 1)").run();
    db.prepare(
      "INSERT INTO question VALUES ('q1', 'qz', 0, 0, 0, 'tf', 'Đúng hay sai?', '{\"options\":[]}', '{}', 30, NULL)",
    ).run();
    db.prepare(
      "INSERT INTO session (id, quiz_id, pin, status, created_at, quiz_snapshot_json) VALUES ('s1', 'qz', '123456', 'lobby', 1, '{}')",
    ).run();
    db.prepare("DELETE FROM quiz WHERE id = 'qz'").run();
    expect(db.prepare('SELECT COUNT(*) FROM question').pluck().get()).toBe(0);
    expect(db.prepare("SELECT quiz_id FROM session WHERE id = 's1'").pluck().get()).toBeNull();
    expect(() =>
      db.prepare("INSERT INTO question VALUES ('q2', 'missing', 0, 0, 0, 'tf', 'p', '{}', '{}', 30, NULL)").run(),
    ).toThrow(/FOREIGN KEY/);
    db.close();
  });
  it('A14: refuses a database written by a newer version, in both languages, and leaves it untouched', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vedich-db-'));
    try {
      const path = join(dir, 'race.db');
      const first = openDb(path);
      first.pragma('user_version = 2');
      first.close();
      expect(() => openDb(path)).toThrow(/phiên bản mới hơn.*newer version/s);
      expect(() => openDb(path)).toThrow(/2/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
