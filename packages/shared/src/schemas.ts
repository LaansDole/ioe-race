import { z } from 'zod';

const mcOption = z.strictObject({ id: z.string().max(64), text: z.string().max(300) });

const answerKey = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('mc'), optionId: z.string().max(64) }),
  z.strictObject({ type: z.literal('tf'), value: z.boolean() }),
  z.strictObject({ type: z.literal('fill'), accepted: z.array(z.string().max(200)).max(20) }),
  z.strictObject({
    type: z.literal('order'),
    orders: z.array(z.array(z.string().max(100)).max(40)).max(10),
  }),
]);

const questionInput = z
  .strictObject({
    id: z.string().max(64).optional(),
    barrierIndex: z.number().int().min(0).max(29),
    isBackup: z.boolean(),
    type: z.enum(['mc', 'tf', 'fill', 'order']),
    prompt: z.string().max(1000),
    options: z.array(mcOption).max(4),
    answer: answerKey,
    timerS: z.number().int().min(1).max(3600),
    mediaPath: z.string().max(300).nullable(),
  })
  .refine((q) => q.answer.type === q.type, { message: 'answer type must equal question type' });

/**
 * Shape check for saving a quiz. Deliberately lenient about emptiness and
 * ranges so a teacher can save a half-written draft; validateQuizForHosting()
 * applies the real rules.
 */
export const quizInputSchema = z.strictObject({
  title: z.string().max(200),
  settings: z.strictObject({
    raceLimitS: z.number().int().min(1).max(36000),
    penaltyS: z.number().int().min(0).max(3600),
    barrierCount: z.number().int().min(1).max(30).nullable(),
  }),
  questions: z.array(questionInput).max(120),
});

export const answerInputSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('mc'), optionId: z.string().max(64) }),
  z.strictObject({ type: z.literal('tf'), value: z.boolean() }),
  z.strictObject({ type: z.literal('fill'), text: z.string().max(200) }),
  z.strictObject({ type: z.literal('order'), words: z.array(z.string().max(100)).max(40) }),
]);

/** Strict on purpose: the leak tests parse every outgoing question with this. */
export const publicQuestionSchema = z.strictObject({
  id: z.string(),
  type: z.enum(['mc', 'tf', 'fill', 'order']),
  prompt: z.string(),
  options: z.array(mcOption),
  chips: z.array(z.string()),
  timerS: z.number(),
  mediaPath: z.string().nullable(),
});
