import { describe, expect, it } from 'vitest';
import { grade } from './grading';
import { shuffle, toPublicQuestion } from './publicQuestion';
import { publicQuestionSchema } from './schemas';
import { fillSecret, makeQuiz, seededRng } from './testing/fixtures';
import type { Question } from './types';

const quiz = makeQuiz(8, 2);

describe('shuffle', () => {
  it('returns a permutation, is deterministic for a seed and does not mutate its input', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const a = shuffle(input, seededRng(7));
    const b = shuffle(input, seededRng(7));
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('toPublicQuestion', () => {
  it('produces exactly the strict public shape for every question type, with no answer material', () => {
    const rng = seededRng(3);
    for (const q of quiz.questions) {
      const pub = toPublicQuestion(q, rng);
      expect(publicQuestionSchema.safeParse(pub).success).toBe(true);
      const json = JSON.stringify(pub);
      expect(json).not.toContain('answer');
      expect(json).not.toContain('accepted');
      expect(json).not.toContain('orders');
      expect(json).not.toContain('optionId');
      if (q.type === 'fill') expect(json).not.toContain(fillSecret(q.id));
    }
  });

  it('multiple choice: keeps every option id and text, adds nothing, and reorders across calls', () => {
    const mc = quiz.questions.find((q) => q.type === 'mc')!;
    const seen = new Set<string>();
    const rng = seededRng(11);
    for (let i = 0; i < 20; i++) {
      const pub = toPublicQuestion(mc, rng);
      expect([...pub.options].sort((x, y) => x.id.localeCompare(y.id))).toEqual(mc.options);
      expect(pub.chips).toEqual([]);
      seen.add(pub.options.map((o) => o.id).join(','));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('word order: chips are a permutation of the words and never arrive in an accepted order', () => {
    const order: Question = {
      id: 'o1',
      barrierIndex: 0,
      isBackup: false,
      type: 'order',
      prompt: 'Order',
      options: [],
      answer: { type: 'order', orders: [['a', 'b'], ['b', 'a']] },
      timerS: 30,
      mediaPath: null,
    };
    const three = quiz.questions.find((q) => q.type === 'order')!;
    const rng = seededRng(5);
    for (let i = 0; i < 50; i++) {
      const pub = toPublicQuestion(three, rng);
      const accepted = (three.answer as { orders: string[][] }).orders;
      expect([...pub.chips].sort()).toEqual([...accepted[0]].sort());
      expect(accepted.some((o) => o.join('|') === pub.chips.join('|'))).toBe(false);
      expect(pub.options).toEqual([]);
    }
    // Both orders of a two-word question are accepted: scrambling is impossible, but it must not hang.
    expect([...toPublicQuestion(order, rng).chips].sort()).toEqual(['a', 'b']);
  });

  it('true/false and fill carry neither options nor chips', () => {
    for (const q of quiz.questions.filter((x) => x.type === 'tf' || x.type === 'fill')) {
      const pub = toPublicQuestion(q, seededRng(1));
      expect(pub.options).toEqual([]);
      expect(pub.chips).toEqual([]);
      expect(pub).toMatchObject({ id: q.id, type: q.type, prompt: q.prompt, timerS: q.timerS, mediaPath: null });
    }
  });
});

describe('scramble vs grading (review A3)', () => {
  it('never deals chips that grade() already accepts, even when two chips differ only by case', () => {
    const q: Question = {
      id: 'o', barrierIndex: 0, isBackup: false, type: 'order', prompt: 'Order', options: [],
      answer: { type: 'order', orders: [['The', 'boy', 'kicked', 'the', 'ball']] },
      timerS: 30, mediaPath: null,
    };
    for (let seed = 1; seed <= 3000; seed++) {
      const { chips } = toPublicQuestion(q, seededRng(seed));
      expect(grade(q.answer, { type: 'order', words: chips }), `seed ${seed}`).toBe(false);
    }
  });
});
