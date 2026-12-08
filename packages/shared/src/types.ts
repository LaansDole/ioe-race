export type QuestionType = 'mc' | 'tf' | 'fill' | 'order';

export interface McOption {
  id: string;
  text: string;
}

/** The correct answer. Exists only on the server and in the teacher console. */
export type AnswerKey =
  | { type: 'mc'; optionId: string }
  | { type: 'tf'; value: boolean }
  | { type: 'fill'; accepted: string[] }
  | { type: 'order'; orders: string[][] };

/** What a student submits. */
export type AnswerInput =
  | { type: 'mc'; optionId: string }
  | { type: 'tf'; value: boolean }
  | { type: 'fill'; text: string }
  | { type: 'order'; words: string[] };

export interface Question {
  id: string;
  /** 0-based barrier this question belongs to. */
  barrierIndex: number;
  isBackup: boolean;
  type: QuestionType;
  prompt: string;
  /** Multiple choice options; empty for every other type. */
  options: McOption[];
  answer: AnswerKey;
  timerS: number;
  mediaPath: string | null;
}

/** The only question shape a student device may receive. */
export interface PublicQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: McOption[];
  /** Word-order chips, scrambled; empty for every other type. */
  chips: string[];
  timerS: number;
  mediaPath: string | null;
}

export interface QuizSettings {
  raceLimitS: number;
  penaltyS: number;
  /** null means "one barrier per primary question". */
  barrierCount: number | null;
}

export const DEFAULT_SETTINGS: QuizSettings = { raceLimitS: 600, penaltyS: 5, barrierCount: null };
export const DEFAULT_TIMER_S = 30;
export const MAX_PLAYERS = 50;

export interface Quiz {
  id: string;
  title: string;
  settings: QuizSettings;
  questions: Question[];
  createdAt: number;
  updatedAt: number;
}

/** Body of PUT /api/quizzes/:id and of JSON import/export. Question ids are optional on input. */
export interface QuizInput {
  title: string;
  settings: QuizSettings;
  questions: (Omit<Question, 'id'> & { id?: string })[];
}

export interface QuizSummary {
  id: string;
  title: string;
  barrierCount: number;
  questionCount: number;
  updatedAt: number;
}

export interface Issue {
  code: string;
  barrierIndex?: number;
  questionId?: string;
}

export type SessionStatus = 'lobby' | 'countdown' | 'running' | 'paused' | 'ended';

export interface PublicPlayer {
  id: string;
  nickname: string;
  carIndex: number;
  connected: boolean;
}

export interface PlayerProgress extends PublicPlayer {
  /** Barriers passed, 0..barrierCount. */
  barrier: number;
  /** Wrong attempts and timeouts so far. */
  penalties: number;
  points: number;
  /** Race-clock ms at which the player arrived at the current barrier (or finished). */
  reachedAtMs: number;
  finishMs: number | null;
}

export interface ResultRow {
  rank: number;
  playerId: string;
  nickname: string;
  carIndex: number;
  number: string;
  barrier: number;
  penalties: number;
  points: number;
  finishMs: number | null;
  /** finishMs plus penalties * penaltyS seconds; null if not finished. */
  totalTimeMs: number | null;
}

export interface SessionInfo {
  id: string;
  pin: string;
  status: SessionStatus;
  quizTitle: string;
  barrierCount: number;
  raceLimitS: number;
  penaltyS: number;
  raceElapsedMs: number;
  joinUrls: string[];
}
