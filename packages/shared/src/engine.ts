import { grade } from './grading';
import type { AnswerInput, Question, QuizSettings } from './types';

export const POINTS_PER_BARRIER = 100;
export const POINTS_WRONG_STEP = 10;
export const POINTS_FLOOR = 10;
/** Minimum race-clock time between two submissions by the same player. */
export const RATE_LIMIT_MS = 500;

export type EndReason = 'allFinished' | 'timeLimit' | 'teacher';
export type SubmitError =
  | 'not_running'
  | 'unknown_player'
  | 'finished'
  | 'stale_question'
  | 'rate_limited'
  | 'expired';

export interface PlayerState {
  id: string;
  nickname: string;
  /** 0-based join order; never reused within a session. */
  carIndex: number;
  /** Barriers passed, 0..barrierCount. */
  barrier: number;
  /** Wrong attempts and timeouts in total. */
  penalties: number;
  /** Wrong attempts and timeouts at the current barrier. */
  wrongAtBarrier: number;
  points: number;
  currentQuestionId: string | null;
  questionShownAtMs: number;
  questionDeadlineMs: number | null;
  /** Race-clock ms at which the player arrived at the current barrier (or finished). */
  reachedAtMs: number;
  finishMs: number | null;
  usedQuestionIds: string[];
  lastAnswerAtMs: number | null;
}

export interface RaceState {
  status: 'lobby' | 'running' | 'ended';
  settings: QuizSettings;
  questions: Question[];
  barrierCount: number;
  players: Record<string, PlayerState>;
  /** Player ids in join order. */
  order: string[];
  nextCarIndex: number;
  endReason: EndReason | null;
}

export type EngineEvent =
  | { kind: 'question'; playerId: string; question: Question; deadlineMs: number }
  | {
      kind: 'result';
      playerId: string;
      questionId: string;
      /** The barrier that was being attempted (0-based). */
      barrierIndex: number;
      correct: boolean;
      timedOut: boolean;
      /** null when the question timed out. */
      answer: AnswerInput | null;
      msTaken: number;
      /** Race-clock ms of this attempt. */
      atMs: number;
      /** Points gained by this attempt. */
      gained: number;
      /** Barriers passed after this attempt. */
      barrier: number;
      points: number;
      penalties: number;
      /** Seconds of penalty added by this attempt. */
      penaltyS: number;
    }
  | { kind: 'finished'; playerId: string; finishMs: number }
  | { kind: 'raceEnd'; reason: EndReason };

export function createRace(quiz: { settings: QuizSettings; questions: Question[] }): RaceState {
  const primaries = quiz.questions.filter((q) => !q.isBackup).length;
  return {
    status: 'lobby',
    settings: quiz.settings,
    questions: quiz.questions,
    barrierCount: Math.min(quiz.settings.barrierCount ?? primaries, primaries),
    players: {},
    order: [],
    nextCarIndex: 0,
    endReason: null,
  };
}

function primaryOf(state: RaceState, barrierIndex: number): Question {
  const q = state.questions.find((x) => !x.isBackup && x.barrierIndex === barrierIndex);
  if (!q) throw new Error(`no primary question for barrier ${barrierIndex}`);
  return q;
}

/**
 * After a wrong answer: the next unused backup of this barrier; else a random
 * unused question that is not the primary of a barrier still ahead in this
 * race; else the barrier's primary again (it will be re-shuffled when sent).
 */
function backupFor(state: RaceState, player: PlayerState, rng: () => number): Question {
  const used = new Set(player.usedQuestionIds);
  const own = state.questions.find(
    (q) => q.isBackup && q.barrierIndex === player.barrier && !used.has(q.id),
  );
  if (own) return own;
  const pool = state.questions.filter(
    (q) => !used.has(q.id) && (q.isBackup || q.barrierIndex >= state.barrierCount),
  );
  if (pool.length > 0) return pool[Math.floor(rng() * pool.length)];
  return primaryOf(state, player.barrier);
}

function issue(player: PlayerState, q: Question, now: number): EngineEvent {
  player.currentQuestionId = q.id;
  player.questionShownAtMs = now;
  player.questionDeadlineMs = now + q.timerS * 1000;
  if (!player.usedQuestionIds.includes(q.id)) player.usedQuestionIds.push(q.id);
  return { kind: 'question', playerId: player.id, question: q, deadlineMs: player.questionDeadlineMs };
}

export function addPlayer(
  state: RaceState,
  id: string,
  nickname: string,
  now: number,
): { player: PlayerState; events: EngineEvent[] } {
  if (state.status === 'ended') throw new Error('race_ended');
  const player: PlayerState = {
    id,
    nickname,
    carIndex: state.nextCarIndex++,
    barrier: 0,
    penalties: 0,
    wrongAtBarrier: 0,
    points: 0,
    currentQuestionId: null,
    questionShownAtMs: now,
    questionDeadlineMs: null,
    reachedAtMs: now,
    finishMs: null,
    usedQuestionIds: [],
    lastAnswerAtMs: null,
  };
  state.players[id] = player;
  state.order.push(id);
  const events = state.status === 'running' ? [issue(player, primaryOf(state, 0), now)] : [];
  return { player, events };
}

export function endRace(state: RaceState, reason: EndReason): EngineEvent[] {
  if (state.status === 'ended') return [];
  state.status = 'ended';
  state.endReason = reason;
  for (const id of state.order) {
    state.players[id].currentQuestionId = null;
    state.players[id].questionDeadlineMs = null;
  }
  return [{ kind: 'raceEnd', reason }];
}

function endIfAllFinished(state: RaceState): EngineEvent[] {
  if (state.status !== 'running' || state.order.length === 0) return [];
  const allDone = state.order.every((id) => state.players[id].finishMs !== null);
  return allDone ? endRace(state, 'allFinished') : [];
}

/** Kick. May end the race if everyone who remains has finished. */
export function removePlayer(state: RaceState, id: string): EngineEvent[] {
  if (!state.players[id]) return [];
  delete state.players[id];
  state.order = state.order.filter((x) => x !== id);
  return endIfAllFinished(state);
}

export function startRace(state: RaceState, now: number): EngineEvent[] {
  if (state.status !== 'lobby') throw new Error('not_in_lobby');
  state.status = 'running';
  return state.order.map((id) => {
    const player = state.players[id];
    player.reachedAtMs = now;
    return issue(player, primaryOf(state, 0), now);
  });
}

function resolve(
  state: RaceState,
  player: PlayerState,
  q: Question,
  correct: boolean,
  answer: AnswerInput | null,
  timedOut: boolean,
  now: number,
  rng: () => number,
): EngineEvent[] {
  const barrierIndex = player.barrier;
  const msTaken = now - player.questionShownAtMs;
  let gained = 0;
  if (correct) {
    gained = Math.max(POINTS_FLOOR, POINTS_PER_BARRIER - POINTS_WRONG_STEP * player.wrongAtBarrier);
    player.points += gained;
    player.barrier += 1;
    player.wrongAtBarrier = 0;
    player.reachedAtMs = now;
  } else {
    player.penalties += 1;
    player.wrongAtBarrier += 1;
  }
  // A timeout does not go through submitAnswer, so set the rate-limit anchor here:
  // without it a straggler answer just past the deadline is graded against the
  // re-issued twin of the same question.
  if (timedOut) player.lastAnswerAtMs = now;
  const events: EngineEvent[] = [
    {
      kind: 'result',
      playerId: player.id,
      questionId: q.id,
      barrierIndex,
      correct,
      timedOut,
      answer,
      msTaken,
      atMs: now,
      gained,
      barrier: player.barrier,
      points: player.points,
      penalties: player.penalties,
      penaltyS: correct ? 0 : state.settings.penaltyS,
    },
  ];
  if (player.barrier >= state.barrierCount) {
    player.finishMs = now;
    player.currentQuestionId = null;
    player.questionDeadlineMs = null;
    events.push({ kind: 'finished', playerId: player.id, finishMs: now });
    events.push(...endIfAllFinished(state));
  } else {
    const next = correct ? primaryOf(state, player.barrier) : backupFor(state, player, rng);
    events.push(issue(player, next, now));
  }
  return events;
}

export function submitAnswer(
  state: RaceState,
  playerId: string,
  questionId: string,
  answer: AnswerInput,
  now: number,
  rng: () => number,
):
  | { ok: true; events: EngineEvent[] }
  /** `events` only with 'expired': the timeout that was applied instead of grading. */
  | { ok: false; error: SubmitError; events?: EngineEvent[] } {
  if (state.status !== 'running') return { ok: false, error: 'not_running' };
  const player = state.players[playerId];
  if (!player) return { ok: false, error: 'unknown_player' };
  if (player.finishMs !== null) return { ok: false, error: 'finished' };
  if (player.currentQuestionId !== questionId) return { ok: false, error: 'stale_question' };
  if (player.lastAnswerAtMs !== null && now - player.lastAnswerAtMs < RATE_LIMIT_MS) {
    return { ok: false, error: 'rate_limited' };
  }
  const q = state.questions.find((x) => x.id === questionId)!;
  // No grace between the deadline and the next tick: a late answer is the timeout itself.
  if (player.questionDeadlineMs !== null && now >= player.questionDeadlineMs) {
    return { ok: false, error: 'expired', events: resolve(state, player, q, false, null, true, now, rng) };
  }
  player.lastAnswerAtMs = now;
  return { ok: true, events: resolve(state, player, q, grade(q.answer, answer), answer, false, now, rng) };
}

/**
 * Call on a fixed interval with the current race-clock time. Expires overdue
 * questions (each counts as a wrong attempt) and enforces the race time limit.
 */
export function tick(state: RaceState, now: number, rng: () => number): EngineEvent[] {
  if (state.status !== 'running') return [];
  if (now >= state.settings.raceLimitS * 1000) return endRace(state, 'timeLimit');
  const events: EngineEvent[] = [];
  for (const id of [...state.order]) {
    if (state.status !== 'running') break;
    const player = state.players[id];
    if (player.finishMs !== null || player.currentQuestionId === null) continue;
    if (player.questionDeadlineMs === null || now < player.questionDeadlineMs) continue;
    const q = state.questions.find((x) => x.id === player.currentQuestionId)!;
    events.push(...resolve(state, player, q, false, null, true, now, rng));
  }
  return events;
}

export function currentQuestion(
  state: RaceState,
  playerId: string,
): { question: Question; deadlineMs: number } | null {
  const player = state.players[playerId];
  if (!player || player.currentQuestionId === null || player.questionDeadlineMs === null) return null;
  const question = state.questions.find((q) => q.id === player.currentQuestionId);
  return question ? { question, deadlineMs: player.questionDeadlineMs } : null;
}
