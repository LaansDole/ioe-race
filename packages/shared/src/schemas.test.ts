import { describe, expect, it } from 'vitest';
import { answerInputSchema, publicQuestionSchema, quizInputSchema } from './schemas';

const draft = {
  title: 'Unit 3',
  settings: { raceLimitS: 600, penaltyS: 5, barrierCount: null },
  questions: [
    {
      barrierIndex: 0,
      isBackup: false,
      type: 'mc',
      prompt: '',
      options: [],
      answer: { type: 'mc', optionId: '' },
      timerS: 30,
      mediaPath: null,
    },
  ],
};

describe('schemas', () => {
  it('quizInputSchema accepts an incomplete draft (emptiness is a hosting issue, not a save error)', () => {
    expect(quizInputSchema.safeParse(draft).success).toBe(true);
  });

  it('quizInputSchema rejects an unknown question type and an answer of a different type', () => {
    const badType = structuredClone(draft) as any;
    badType.questions[0].type = 'essay';
    expect(quizInputSchema.safeParse(badType).success).toBe(false);

    const mismatched = structuredClone(draft) as any;
    mismatched.questions[0].answer = { type: 'tf', value: true };
    expect(quizInputSchema.safeParse(mismatched).success).toBe(false);
  });

  it('answerInputSchema accepts each answer shape and rejects malformed ones', () => {
    expect(answerInputSchema.safeParse({ type: 'mc', optionId: 'a' }).success).toBe(true);
    expect(answerInputSchema.safeParse({ type: 'tf', value: false }).success).toBe(true);
    expect(answerInputSchema.safeParse({ type: 'fill', text: 'went' }).success).toBe(true);
    expect(answerInputSchema.safeParse({ type: 'order', words: ['I', 'am'] }).success).toBe(true);
    expect(answerInputSchema.safeParse({ type: 'fill', text: 5 }).success).toBe(false);
    expect(answerInputSchema.safeParse({ type: 'fill', text: 'x'.repeat(201) }).success).toBe(false);
    expect(answerInputSchema.safeParse({ type: 'order', words: Array(41).fill('a') }).success).toBe(false);
    expect(answerInputSchema.safeParse({ optionId: 'a' }).success).toBe(false);
  });

  it('publicQuestionSchema is strict: any extra key such as "answer" is rejected', () => {
    const pub = {
      id: 'q1',
      type: 'fill',
      prompt: 'She ___ to school.',
      options: [],
      chips: [],
      timerS: 30,
      mediaPath: null,
    };
    expect(publicQuestionSchema.safeParse(pub).success).toBe(true);
    expect(publicQuestionSchema.safeParse({ ...pub, answer: { type: 'fill', accepted: ['goes'] } }).success).toBe(false);
    expect(publicQuestionSchema.safeParse({ ...pub, options: [{ id: 'a', text: 'x', correct: true }] }).success).toBe(false);
  });
});
