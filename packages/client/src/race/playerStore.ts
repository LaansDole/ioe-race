import type {
  CountdownMsg,
  FinishedMsg,
  JoinAck,
  PublicPlayer,
  QuestionMsg,
  RaceEndMsg,
  ResultMsg,
  ResultRow,
  ResumeAck,
  SessionInfo,
  StateMsg,
} from '@ioe-race/shared';
import { anchorFrom, type ClockAnchor } from './useClock';

export type PlayerPhase = 'join' | 'waiting' | 'countdown' | 'question' | 'finished' | 'final' | 'kicked';

export interface Feedback {
  correct: boolean;
  timedOut: boolean;
  gained: number;
  penaltyS: number;
  /** Client time the result arrived; drives the 2 s penalty tag and the gate hold. */
  at: number;
}

export interface PlayerState {
  phase: PlayerPhase;
  /** Last join/resume error code, shown on the join screen. */
  error: string | null;
  player: PublicPlayer | null;
  session: SessionInfo | null;
  clock: ClockAnchor | null;
  paused: boolean;
  offline: boolean;
  countdown: { ms: number; at: number } | null;
  question: QuestionMsg | null;
  /** Race-clock ms at which the current question times out. */
  deadlineMs: number;
  barrier: number;
  points: number;
  penalties: number;
  feedback: Feedback | null;
  finished: FinishedMsg | null;
  results: ResultRow[] | null;
}

export type PlayerAction =
  | { type: 'joined'; ack: JoinAck; at: number }
  | { type: 'resumed'; ack: ResumeAck; at: number }
  | { type: 'joinFailed'; error: string }
  | { type: 'resumeFailed'; error: string }
  | { type: 'countdown'; msg: CountdownMsg; at: number }
  | { type: 'state'; msg: StateMsg; at: number }
  | { type: 'question'; msg: QuestionMsg; at: number }
  | { type: 'result'; msg: ResultMsg; at: number }
  | { type: 'finished'; msg: FinishedMsg }
  | { type: 'raceEnd'; msg: RaceEndMsg }
  | { type: 'kicked' }
  | { type: 'connection'; online: boolean }
  | { type: 'reset' };

export const initialPlayerState: PlayerState = {
  phase: 'join',
  error: null,
  player: null,
  session: null,
  clock: null,
  paused: false,
  offline: false,
  countdown: null,
  question: null,
  deadlineMs: 0,
  barrier: 0,
  points: 0,
  penalties: 0,
  feedback: null,
  finished: null,
  results: null,
};

export const FEEDBACK_MS = 2000;
export const GATE_HOLD_MS = 900;
export const FORGET_TOKEN_ERRORS: readonly string[] = ['bad_token', 'kicked', 'ended'];
/**
 * On polling transport the server's first question/finished for this player can be
 * dispatched before the join/resume ack (the ack resolves in a microtask, the event
 * synchronously). Carry what already arrived into the session state instead of losing it.
 */
function earlyCarried(state: PlayerState): Partial<PlayerState> {
  if (state.player !== null || (state.question === null && state.finished === null)) return {};
  return { phase: state.phase, question: state.question, deadlineMs: state.deadlineMs, finished: state.finished };
}

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case 'joined': {
      const { player, session } = action.ack;
      const carried = earlyCarried(state);
      return {
        ...initialPlayerState,
        ...carried,
        phase: carried.phase ?? 'waiting',
        offline: state.offline,
        player,
        session,
        clock: anchorFrom(session.raceElapsedMs, session.status, action.at),
        paused: session.status === 'paused',
      };
    }
    case 'resumed': {
      const { player: p, session } = action.ack;
      const player: PublicPlayer = { id: p.id, nickname: p.nickname, carIndex: p.carIndex, connected: p.connected };
      // A reconnect of the same player keeps the question on screen until the server re-sends it.
      const same = state.player?.id === p.id;
      const carried = same ? {} : earlyCarried(state);
      return {
        ...(same ? state : { ...initialPlayerState, ...carried }),
        phase: same ? state.phase : carried.phase ?? 'waiting',
        error: null,
        offline: state.offline,
        player,
        session,
        clock: anchorFrom(session.raceElapsedMs, session.status, action.at),
        paused: session.status === 'paused',
        barrier: p.barrier,
        penalties: p.penalties,
        points: p.points,
      };
    }
    case 'joinFailed':
      return { ...state, error: action.error };
    case 'resumeFailed':
      return action.error === 'kicked'
        ? { ...initialPlayerState, phase: 'kicked' }
        : { ...initialPlayerState, offline: state.offline, error: action.error === 'ended' ? 'ended' : null };
    case 'countdown':
      if (!state.session) return state;
      return {
        ...state,
        phase: 'countdown',
        countdown: { ms: action.msg.ms, at: action.at },
        session: { ...state.session, status: 'countdown' },
      };
    case 'state': {
      if (!state.session) return state;
      const { status, raceElapsedMs } = action.msg;
      return {
        ...state,
        session: { ...state.session, status, raceElapsedMs },
        clock: anchorFrom(raceElapsedMs, status, action.at),
        paused: status === 'paused',
      };
    }
    case 'question': {
      if (state.phase === 'final') return state;
      const { msg } = action;
      // Every send re-shuffles options and chips; keeping the arrangement already on
      // screen preserves an in-progress draft and the order-question rail.
      const question =
        state.question?.question.id === msg.question.id ? { ...msg, question: state.question.question } : msg;
      return {
        ...state,
        phase: 'question',
        question,
        deadlineMs: msg.raceElapsedMs + msg.remainingMs,
        barrier: msg.barrierIndex,
        clock: { raceElapsedMs: msg.raceElapsedMs, at: action.at, running: !state.paused },
      };
    }
    case 'result': {
      const { correct, timedOut, gained, penaltyS, barrier, points, penalties } = action.msg;
      return { ...state, barrier, points, penalties, feedback: { correct, timedOut, gained, penaltyS, at: action.at } };
    }
    case 'finished':
      return {
        ...state,
        phase: 'finished',
        finished: action.msg,
        points: action.msg.points,
        barrier: state.session?.barrierCount ?? state.barrier,
        question: null,
      };
    case 'raceEnd':
      return {
        ...state,
        phase: 'final',
        results: action.msg.results,
        question: null,
        paused: false,
        clock: state.clock && { ...state.clock, running: false },
        session: state.session && { ...state.session, status: 'ended' },
      };
    case 'kicked':
      return { ...initialPlayerState, phase: 'kicked' };
    case 'connection':
      return { ...state, offline: !action.online };
    case 'reset':
      return initialPlayerState;
  }
}

export function questionRemainingMs(state: PlayerState, elapsedMs: number): number {
  return Math.max(0, state.deadlineMs - elapsedMs);
}

export function feedbackVisible(feedback: Feedback | null, now: number): boolean {
  return feedback !== null && now - feedback.at < FEEDBACK_MS;
}

export function gateOpen(feedback: Feedback | null, now: number): boolean {
  return feedback?.correct === true && now - feedback.at < GATE_HOLD_MS;
}

export function ownResult(state: PlayerState): ResultRow | null {
  return state.results?.find((r) => r.playerId === state.player?.id) ?? null;
}

export function forgetsToken(error: string): boolean {
  return FORGET_TOKEN_ERRORS.includes(error);
}
