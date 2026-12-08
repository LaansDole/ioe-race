import { createHash } from 'node:crypto';
import {
  carIdentity,
  type AnswerInput,
  type AttemptRecord,
  type Question,
  type QuizSettings,
  type SessionStatus,
} from '@ioe-race/shared';
import type { Db } from './open';

export type DbStatus = 'lobby' | 'running' | 'ended';

export function dbStatus(status: SessionStatus): DbStatus {
  if (status === 'lobby' || status === 'countdown') return 'lobby';
  return status === 'ended' ? 'ended' : 'running';
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface QuizSnapshot {
  title: string;
  settings: QuizSettings;
  questions: Question[];
}

export interface SessionRow {
  id: string;
  quizId: string | null;
  pin: string;
  status: DbStatus;
  startedAt: number | null;
  endedAt: number | null;
  createdAt: number;
  quizSnapshot: QuizSnapshot;
  /** Engine and clock snapshot; always written by createSession. */
  stateJson: string;
}

export interface PlayerRow {
  id: string;
  sessionId: string;
  nickname: string;
  carIndex: number;
  tokenHash: string;
  connected: boolean;
  kicked: boolean;
  joinedAt: number;
}

export interface AttemptRow extends AttemptRecord {
  questionId: string;
  answer: AnswerInput | null;
  timedOut: boolean;
  msTaken: number;
}

interface SessionDbRow {
  id: string;
  quiz_id: string | null;
  pin: string;
  status: DbStatus;
  started_at: number | null;
  ended_at: number | null;
  created_at: number;
  quiz_snapshot_json: string;
  state_json: string;
}

interface PlayerDbRow {
  id: string;
  session_id: string;
  nickname: string;
  car_index: number;
  token_hash: string;
  connected: number;
  kicked: number;
  joined_at: number;
}

interface AttemptDbRow {
  player_id: string;
  question_id: string;
  barrier_index: number;
  answer_json: string | null;
  correct: number;
  timed_out: number;
  ms_taken: number;
  at_ms: number;
}

const toSession = (r: SessionDbRow): SessionRow => ({
  id: r.id,
  quizId: r.quiz_id,
  pin: r.pin,
  status: r.status,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  createdAt: r.created_at,
  quizSnapshot: JSON.parse(r.quiz_snapshot_json) as QuizSnapshot,
  stateJson: r.state_json,
});

const toPlayer = (r: PlayerDbRow): PlayerRow => ({
  id: r.id,
  sessionId: r.session_id,
  nickname: r.nickname,
  carIndex: r.car_index,
  tokenHash: r.token_hash,
  connected: r.connected === 1,
  kicked: r.kicked === 1,
  joinedAt: r.joined_at,
});

const toAttempt = (r: AttemptDbRow): AttemptRow => ({
  playerId: r.player_id,
  questionId: r.question_id,
  barrierIndex: r.barrier_index,
  answer: r.answer_json === null ? null : (JSON.parse(r.answer_json) as AnswerInput),
  correct: r.correct === 1,
  timedOut: r.timed_out === 1,
  msTaken: r.ms_taken,
  atMs: r.at_ms,
});

export type SessionRepo = ReturnType<typeof createSessionRepo>;

export function createSessionRepo(db: Db, now: () => number) {
  const sql = {
    insertSession: db.prepare(
      `INSERT INTO session (id, quiz_id, pin, status, created_at, quiz_snapshot_json, state_json)
       VALUES (?, ?, ?, 'lobby', ?, ?, ?)`,
    ),
    getSession: db.prepare('SELECT * FROM session WHERE id = ?'),
    endedPin: db.prepare(`SELECT 1 FROM session WHERE pin = ? AND status = 'ended' LIMIT 1`),
    unfinished: db.prepare(`SELECT * FROM session WHERE status <> 'ended' ORDER BY created_at, id`),
    updateSession: db.prepare(
      `UPDATE session SET status = @status, state_json = @stateJson,
         started_at = COALESCE(@startedAt, started_at), ended_at = COALESCE(@endedAt, ended_at)
       WHERE id = @id`,
    ),
    insertPlayer: db.prepare(
      `INSERT INTO player (id, session_id, nickname, color, car_index, token_hash, connected, kicked, joined_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)`,
    ),
    playerByHash: db.prepare('SELECT * FROM player WHERE token_hash = ?'),
    players: db.prepare('SELECT * FROM player WHERE session_id = ? ORDER BY car_index'),
    setConnected: db.prepare('UPDATE player SET connected = ? WHERE id = ?'),
    resetConnected: db.prepare('UPDATE player SET connected = 0 WHERE session_id = ?'),
    setKicked: db.prepare('UPDATE player SET kicked = 1, connected = 0 WHERE id = ?'),
    insertAttempt: db.prepare(
      `INSERT INTO attempt (session_id, player_id, question_id, barrier_index, answer_json,
         correct, timed_out, ms_taken, at_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    attempts: db.prepare(
      `SELECT player_id, question_id, barrier_index, answer_json, correct, timed_out, ms_taken, at_ms
       FROM attempt WHERE session_id = ? ORDER BY id`,
    ),
  };

  return {
    transaction<T>(fn: () => T): T {
      return db.transaction(fn)();
    },
    createSession(s: { id: string; quizId: string; pin: string; snapshot: QuizSnapshot; stateJson: string }): void {
      sql.insertSession.run(s.id, s.quizId, s.pin, now(), JSON.stringify(s.snapshot), s.stateJson);
    },
    getSession(id: string): SessionRow | null {
      const row = sql.getSession.get(id) as SessionDbRow | undefined;
      return row ? toSession(row) : null;
    },
    /** True when a session that has ended used this PIN. */
    hasEndedPin(pin: string): boolean {
      return sql.endedPin.get(pin) !== undefined;
    },
    listUnfinished(): SessionRow[] {
      return (sql.unfinished.all() as SessionDbRow[]).map(toSession);
    },
    updateSession(
      id: string,
      u: { status: DbStatus; stateJson: string; startedAt?: number; endedAt?: number },
    ): void {
      sql.updateSession.run({
        id,
        status: u.status,
        stateJson: u.stateJson,
        startedAt: u.startedAt ?? null,
        endedAt: u.endedAt ?? null,
      });
    },
    addPlayer(p: { id: string; sessionId: string; nickname: string; carIndex: number; tokenHash: string }): void {
      sql.insertPlayer.run(p.id, p.sessionId, p.nickname, carIdentity(p.carIndex).body, p.carIndex, p.tokenHash, now());
    },
    // ponytail: token_hash has no index; one scan per resume is fine at classroom scale.
    findPlayerByToken(token: string): PlayerRow | null {
      const row = sql.playerByHash.get(hashToken(token)) as PlayerDbRow | undefined;
      return row ? toPlayer(row) : null;
    },
    listPlayers(sessionId: string): PlayerRow[] {
      return (sql.players.all(sessionId) as PlayerDbRow[]).map(toPlayer);
    },
    setConnected(playerId: string, connected: boolean): void {
      sql.setConnected.run(connected ? 1 : 0, playerId);
    },
    resetConnected(sessionId: string): void {
      sql.resetConnected.run(sessionId);
    },
    setKicked(playerId: string): void {
      sql.setKicked.run(playerId);
    },
    addAttempt(sessionId: string, a: AttemptRow): void {
      sql.insertAttempt.run(
        sessionId,
        a.playerId,
        a.questionId,
        a.barrierIndex,
        a.answer === null ? null : JSON.stringify(a.answer),
        a.correct ? 1 : 0,
        a.timedOut ? 1 : 0,
        a.msTaken,
        a.atMs,
        now(),
      );
    },
    listAttempts(sessionId: string): AttemptRow[] {
      return (sql.attempts.all(sessionId) as AttemptDbRow[]).map(toAttempt);
    },
  };
}
