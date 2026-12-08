import Database from 'better-sqlite3';

export type Db = Database.Database;

const SCHEMA_V1 = `
CREATE TABLE teacher (id TEXT PRIMARY KEY, name TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE quiz (id TEXT PRIMARY KEY, title TEXT NOT NULL, settings_json TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE question (id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES quiz(id) ON DELETE CASCADE,
  barrier_index INTEGER NOT NULL, is_backup INTEGER NOT NULL, position INTEGER NOT NULL,
  type TEXT NOT NULL, prompt TEXT NOT NULL, payload_json TEXT NOT NULL, answer_json TEXT NOT NULL,
  timer_s INTEGER NOT NULL, media_path TEXT);
CREATE TABLE session (id TEXT PRIMARY KEY,
  quiz_id TEXT REFERENCES quiz(id) ON DELETE SET NULL,
  pin TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('lobby','running','ended')),
  started_at INTEGER, ended_at INTEGER, created_at INTEGER NOT NULL,
  quiz_snapshot_json TEXT NOT NULL, state_json TEXT);
CREATE TABLE player (id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL, color TEXT NOT NULL, car_index INTEGER NOT NULL,
  token_hash TEXT NOT NULL, connected INTEGER NOT NULL, kicked INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL);
CREATE TABLE attempt (id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES player(id),
  question_id TEXT NOT NULL, barrier_index INTEGER NOT NULL, answer_json TEXT,
  correct INTEGER NOT NULL, timed_out INTEGER NOT NULL DEFAULT 0,
  ms_taken INTEGER NOT NULL, at_ms INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX attempt_session ON attempt(session_id, id);
CREATE INDEX question_quiz ON question(quiz_id, position);
`;

const LATEST_VERSION = 1;

/** Brings the schema up to date. Each version runs once, inside a transaction. */
export function migrate(db: Db): void {
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version > LATEST_VERSION) {
    throw new Error(
      `Cơ sở dữ liệu này do phiên bản mới hơn của Về Đích tạo ra (lược đồ ${version}, bản này chỉ hiểu đến ${LATEST_VERSION}). ` +
        `Cập nhật ứng dụng rồi chạy lại. / This database was written by a newer version of Về Đích ` +
        `(schema ${version}, this build understands up to ${LATEST_VERSION}). Update the app and start it again.`,
    );
  }
  if (version < 1) {
    db.transaction(() => {
      db.exec(SCHEMA_V1);
      db.pragma('user_version = 1');
    })();
  }
}

export function openDb(path: string): Db {
  const db = new Database(path);
  try {
    db.pragma('foreign_keys = ON');
    if (path !== ':memory:') db.pragma('journal_mode = WAL');
    migrate(db);
  } catch (err) {
    db.close();
    throw err;
  }
  return db;
}
