import type {
  AnswerInput,
  PlayerProgress,
  PublicPlayer,
  PublicQuestion,
  ResultRow,
  SessionInfo,
  SessionStatus,
} from './types';

export const EVENTS = {
  join: 'join',
  resume: 'resume',
  answer: 'answer',
  hostStart: 'host:start',
  hostPause: 'host:pause',
  hostResume: 'host:resume',
  hostEnd: 'host:end',
  hostKick: 'host:kick',
  snapshot: 'snapshot',
  lobby: 'lobby',
  countdown: 'countdown',
  state: 'state',
  question: 'question',
  result: 'result',
  finished: 'finished',
  progress: 'progress',
  raceEnd: 'raceEnd',
  kicked: 'kicked',
} as const;

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export type SocketAuth =
  | { role: 'player' }
  | { role: 'screen'; sessionId: string }
  | { role: 'teacher'; sessionId: string };

export interface JoinPayload {
  pin: string;
  nickname: string;
}
export interface JoinAck {
  playerToken: string;
  player: PublicPlayer;
  session: SessionInfo;
}
export interface ResumePayload {
  playerToken: string;
}
export interface ResumeAck {
  player: PlayerProgress;
  session: SessionInfo;
}
export interface AnswerPayload {
  questionId: string;
  answer: AnswerInput;
}
export interface KickPayload {
  playerId: string;
}

export interface SnapshotMsg {
  session: SessionInfo;
  players: PlayerProgress[];
  /** Present only while status is 'countdown': its full length and what is left of it. */
  countdown?: { ms: number; remainingMs: number };
}
export interface LobbyMsg {
  players: PublicPlayer[];
}
export interface CountdownMsg {
  ms: number;
}
export interface StateMsg {
  status: SessionStatus;
  raceElapsedMs: number;
}
export interface QuestionMsg {
  question: PublicQuestion;
  remainingMs: number;
  barrierIndex: number;
  barrierCount: number;
  raceElapsedMs: number;
}
export interface ResultMsg {
  correct: boolean;
  timedOut: boolean;
  /** Barriers passed after this result. */
  barrier: number;
  /** Points gained by this result (0 when wrong). */
  gained: number;
  points: number;
  penalties: number;
  /** Seconds added by this result (0 when correct). */
  penaltyS: number;
}
export interface FinishedMsg {
  rank: number;
  finishMs: number;
  totalTimeMs: number;
  points: number;
}
export interface RaceEndMsg {
  results: ResultRow[];
}
