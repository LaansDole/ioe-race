import type { AnswerInput, Question, QuizSettings } from '../types';
import { DEFAULT_SETTINGS } from '../types';

/** Deterministic PRNG (mulberry32). */
export function seededRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The accepted answer of a fixture fill question; a sentinel the leak tests search for. */
export function fillSecret(id: string): string {
  return `SECRET-${id}`;
}

function makeQuestion(id: string, barrierIndex: number, isBackup: boolean, kind: number): Question {
  const base = { id, barrierIndex, isBackup, timerS: 30, mediaPath: null };
  switch (kind % 4) {
    case 0:
      return {
        ...base,
        type: 'mc',
        prompt: `Choose (${id})`,
        options: ['a', 'b', 'c', 'd'].map((x) => ({ id: `${id}-${x}`, text: `Option ${x} of ${id}` })),
        answer: { type: 'mc', optionId: `${id}-b` },
      };
    case 1:
      return {
        ...base,
        type: 'tf',
        prompt: `True or false (${id})`,
        options: [],
        answer: { type: 'tf', value: true },
      };
    case 2:
      return {
        ...base,
        type: 'fill',
        prompt: `Fill ___ (${id})`,
        options: [],
        answer: { type: 'fill', accepted: [fillSecret(id)] },
      };
    default:
      return {
        ...base,
        type: 'order',
        prompt: `Order the words (${id})`,
        options: [],
        answer: { type: 'order', orders: [[`${id}-one`, `${id}-two`, `${id}-three`]] },
      };
  }
}

/**
 * Primaries are `q0`..`q<n-1>` with types rotating mc, tf, fill, order.
 * Backups of barrier b are `q<b>b0`, `q<b>b1`, ... with the next type in the rotation.
 */
export function makeQuiz(
  barriers = 5,
  backupsPerBarrier = 1,
  settings: Partial<QuizSettings> = {},
): { settings: QuizSettings; questions: Question[] } {
  const questions: Question[] = [];
  for (let b = 0; b < barriers; b++) {
    questions.push(makeQuestion(`q${b}`, b, false, b));
    for (let k = 0; k < backupsPerBarrier; k++) {
      questions.push(makeQuestion(`q${b}b${k}`, b, true, b + k + 1));
    }
  }
  return { settings: { ...DEFAULT_SETTINGS, ...settings }, questions };
}

export function correctAnswer(q: Question): AnswerInput {
  switch (q.answer.type) {
    case 'mc':
      return { type: 'mc', optionId: q.answer.optionId };
    case 'tf':
      return { type: 'tf', value: q.answer.value };
    case 'fill':
      return { type: 'fill', text: q.answer.accepted[0] };
    case 'order':
      return { type: 'order', words: [...q.answer.orders[0]] };
  }
}

export function wrongAnswer(q: Question): AnswerInput {
  switch (q.answer.type) {
    case 'mc': {
      const key = q.answer.optionId;
      return { type: 'mc', optionId: q.options.find((o) => o.id !== key)!.id };
    }
    case 'tf':
      return { type: 'tf', value: !q.answer.value };
    case 'fill':
      return { type: 'fill', text: '__wrong__' };
    case 'order':
      return { type: 'order', words: [...q.answer.orders[0]].reverse() };
  }
}
