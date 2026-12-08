import { currentQuestion, type Ack, type Quiz, type QuizSettings } from '@ioe-race/shared';
import { correctAnswer, makeQuiz, seededRng, wrongAnswer } from '@ioe-race/shared/testing';
import { loadConfig, type AppConfig } from '../config';
import { openDb, type Db } from '../db/open';
import { createQuizRepo, type QuizRepo } from '../db/quizRepo';
import { createSessionRepo, type SessionRepo } from '../db/sessionRepo';
import { SessionManager } from '../race/manager';

export interface Sent {
  room: string;
  event: string;
  // Tests read fields of many payload shapes; `any` keeps them short.
  payload: any;
}

export interface Harness {
  db: Db;
  manager: SessionManager;
  repo: SessionRepo;
  quizzes: QuizRepo;
  sent: Sent[];
  disconnected: string[];
  clock: { t: number };
  advance(ms: number): void;
  seed(barriers?: number, backups?: number, settings?: Partial<QuizSettings>): Quiz;
  host(quiz: Quiz): { sessionId: string; pin: string };
  /** Joins and connects one socket for the player. */
  join(pin: string, nickname: string): { playerId: string; token: string };
  to(room: string, event: string): any[];
  answerCurrent(sessionId: string, playerId: string, correct: boolean): Ack;
  /** Lets a 0 ms countdown timer fire. */
  flush(): Promise<void>;
}

export function createHarness(opts: { db?: Db; clock?: { t: number }; countdownMs?: number } = {}): Harness {
  const db = opts.db ?? openDb(':memory:');
  const clock = opts.clock ?? { t: 1_000_000 };
  const config: AppConfig = {
    ...loadConfig({ DB_PATH: ':memory:' }),
    countdownMs: opts.countdownMs ?? 0,
    tickMs: 3_600_000,
    now: () => clock.t,
    rng: seededRng(7),
  };
  const quizzes = createQuizRepo(db, config.now);
  const repo = createSessionRepo(db, config.now);
  const sent: Sent[] = [];
  const disconnected: string[] = [];
  const manager = new SessionManager({
    config,
    repo,
    quizzes,
    outbox: {
      emit: (room, event, payload) => sent.push({ room, event, payload }),
      disconnect: (room) => disconnected.push(room),
    },
  });
  return {
    db,
    manager,
    repo,
    quizzes,
    sent,
    disconnected,
    clock,
    advance: (ms) => {
      clock.t += ms;
    },
    seed: (barriers = 5, backups = 1, settings = {}) =>
      quizzes.createFromInput({ title: 'Unit 3', ...makeQuiz(barriers, backups, settings) }),
    host: (quiz) => {
      const r = manager.create(quiz.id);
      if (!r.ok) throw new Error(r.error);
      return { sessionId: r.sessionId, pin: r.pin };
    },
    join: (pin, nickname) => {
      const r = manager.join(pin, nickname);
      if (!r.ok) throw new Error(r.error);
      manager.connect(r.sessionId, r.player.id);
      return { playerId: r.player.id, token: r.playerToken };
    },
    to: (room, event) => sent.filter((m) => m.room === room && m.event === event).map((m) => m.payload),
    answerCurrent: (sessionId, playerId, correct) => {
      const cur = currentQuestion(manager.get(sessionId)!.race, playerId);
      if (!cur) throw new Error('no current question');
      const q = cur.question;
      return manager.answer(sessionId, playerId, { questionId: q.id, answer: correct ? correctAnswer(q) : wrongAnswer(q) });
    },
    flush: () => new Promise((resolve) => setTimeout(resolve, 5)),
  };
}
