import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { makeQuiz } from '@ioe-race/shared/testing';
import { openDb } from './open';
import { createQuizRepo } from './quizRepo';
import { createSessionRepo, dbStatus, hashToken } from './sessionRepo';

function setup() {
  const db = openDb(':memory:');
  let t = 5_000;
  const quizzes = createQuizRepo(db, () => t);
  const quiz = quizzes.createFromInput({ title: 'Unit 3', ...makeQuiz(5, 1) });
  const repo = createSessionRepo(db, () => t);
  const snapshot = { title: quiz.title, settings: quiz.settings, questions: quiz.questions };
  repo.createSession({ id: 's1', quizId: quiz.id, pin: '012345', snapshot, stateJson: '{"v":1}' });
  return { db, quizzes, quiz, repo, snapshot, setTime: (ms: number) => (t = ms) };
}

it('stores a session with its frozen quiz snapshot, starting in the lobby', () => {
  const { repo, quiz, snapshot } = setup();
  expect(repo.getSession('s1')).toEqual({
    id: 's1',
    quizId: quiz.id,
    pin: '012345',
    status: 'lobby',
    startedAt: null,
    endedAt: null,
    createdAt: 5_000,
    quizSnapshot: snapshot,
    stateJson: '{"v":1}',
  });
  expect(repo.getSession('nope')).toBeNull();
});

it('maps the five live statuses onto the three stored ones and records start and end times', () => {
  expect(['lobby', 'countdown', 'running', 'paused', 'ended'].map((s) => dbStatus(s as never))).toEqual([
    'lobby',
    'lobby',
    'running',
    'running',
    'ended',
  ]);
  const { repo } = setup();
  repo.updateSession('s1', { status: 'running', stateJson: '{"v":2}', startedAt: 6_000 });
  repo.updateSession('s1', { status: 'running', stateJson: '{"v":3}' });
  expect(repo.getSession('s1')).toMatchObject({ status: 'running', startedAt: 6_000, endedAt: null, stateJson: '{"v":3}' });
  repo.updateSession('s1', { status: 'ended', stateJson: '{"v":4}', endedAt: 9_000 });
  expect(repo.getSession('s1')).toMatchObject({ status: 'ended', startedAt: 6_000, endedAt: 9_000 });
});

it('stores only a sha256 hash of the player token and finds the player by token', () => {
  const { db, repo } = setup();
  repo.addPlayer({ id: 'p1', sessionId: 's1', nickname: 'An', carIndex: 0, tokenHash: hashToken('tok-1') });
  const raw = db.prepare('SELECT token_hash, color FROM player WHERE id = ?').get('p1') as {
    token_hash: string;
    color: string;
  };
  expect(raw.token_hash).toBe(createHash('sha256').update('tok-1').digest('hex'));
  expect(raw.color).toBe('vermilion');
  expect(JSON.stringify(db.prepare('SELECT * FROM player').all())).not.toContain('tok-1');
  expect(repo.findPlayerByToken('tok-1')).toEqual({
    id: 'p1',
    sessionId: 's1',
    nickname: 'An',
    carIndex: 0,
    tokenHash: raw.token_hash,
    connected: false,
    kicked: false,
    joinedAt: 5_000,
  });
  expect(repo.findPlayerByToken('tok-2')).toBeNull();
});

it('tracks connected and kicked flags and lists players in join order', () => {
  const { repo } = setup();
  repo.addPlayer({ id: 'p2', sessionId: 's1', nickname: 'Bình', carIndex: 1, tokenHash: hashToken('b') });
  repo.addPlayer({ id: 'p1', sessionId: 's1', nickname: 'An', carIndex: 0, tokenHash: hashToken('a') });
  repo.setConnected('p1', true);
  repo.setConnected('p2', true);
  repo.setKicked('p2');
  expect(repo.listPlayers('s1').map((p) => [p.id, p.connected, p.kicked])).toEqual([
    ['p1', true, false],
    ['p2', false, true],
  ]);
  repo.resetConnected('s1');
  expect(repo.listPlayers('s1').every((p) => !p.connected)).toBe(true);
});

it('lists attempts in the order they were written, with answers round-tripped', () => {
  const { repo, setTime } = setup();
  repo.addPlayer({ id: 'p1', sessionId: 's1', nickname: 'An', carIndex: 0, tokenHash: hashToken('a') });
  setTime(7_000);
  repo.transaction(() => {
    repo.addAttempt('s1', {
      playerId: 'p1',
      questionId: 'q0',
      barrierIndex: 0,
      answer: { type: 'fill', text: 'went' },
      correct: false,
      timedOut: false,
      msTaken: 1_200,
      atMs: 1_200,
    });
    repo.addAttempt('s1', {
      playerId: 'p1',
      questionId: 'q0b0',
      barrierIndex: 0,
      answer: null,
      correct: false,
      timedOut: true,
      msTaken: 30_000,
      atMs: 31_200,
    });
  });
  expect(repo.listAttempts('s1')).toEqual([
    { playerId: 'p1', questionId: 'q0', barrierIndex: 0, answer: { type: 'fill', text: 'went' }, correct: false, timedOut: false, msTaken: 1_200, atMs: 1_200 },
    { playerId: 'p1', questionId: 'q0b0', barrierIndex: 0, answer: null, correct: false, timedOut: true, msTaken: 30_000, atMs: 31_200 },
  ]);
});

it('listUnfinished skips ended sessions, and deleting the quiz keeps the session', () => {
  const { repo, quizzes, quiz, snapshot } = setup();
  repo.createSession({ id: 's2', quizId: quiz.id, pin: '222222', snapshot, stateJson: '{}' });
  repo.updateSession('s2', { status: 'ended', stateJson: '{}', endedAt: 8_000 });
  expect(repo.listUnfinished().map((s) => s.id)).toEqual(['s1']);
  expect(quizzes.remove(quiz.id)).toBe(true);
  expect(repo.getSession('s1')).toMatchObject({ quizId: null, quizSnapshot: snapshot });
});
