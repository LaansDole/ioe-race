import { describe, expect, it } from 'vitest';
import { makeQuiz } from './testing/fixtures';
import type { Question } from './types';
import { validateQuizForHosting } from './validate';

const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

describe('validateQuizForHosting', () => {
  it('a complete quiz has no errors; barriers without backups produce one warning each', () => {
    expect(validateQuizForHosting(makeQuiz(5, 1))).toEqual({ errors: [], warnings: [] });
    const bare = validateQuizForHosting(makeQuiz(5, 0));
    expect(bare.errors).toEqual([]);
    expect(bare.warnings).toEqual([0, 1, 2, 3, 4].map((b) => ({ code: 'no_backups', barrierIndex: b })));
  });

  it('requires 5 to 30 barriers and settings inside the spec ranges', () => {
    expect(codes(validateQuizForHosting(makeQuiz(4, 1)).errors)).toEqual(['too_few_barriers']);
    expect(codes(validateQuizForHosting(makeQuiz(31, 0)).errors)).toContain('too_many_barriers');
    const bad = makeQuiz(5, 1, { raceLimitS: 30, penaltyS: 61, barrierCount: 3 });
    expect(codes(validateQuizForHosting(bad).errors)).toEqual([
      'race_limit_range',
      'penalty_range',
      'barrier_count_range',
    ]);
    expect(validateQuizForHosting(makeQuiz(8, 1, { barrierCount: 5 })).errors).toEqual([]);
    expect(codes(validateQuizForHosting(makeQuiz(6, 1, { barrierCount: 7 })).errors)).toEqual([
      'barrier_count_range',
    ]);
  });

  it('requires exactly one primary question for every barrier index from 0 up', () => {
    const gap = makeQuiz(6, 1);
    gap.questions = gap.questions.filter((q) => !(q.barrierIndex === 2 && !q.isBackup));
    expect(validateQuizForHosting(gap).errors).toContainEqual({ code: 'barrier_gap', barrierIndex: 2 });

    const dup = makeQuiz(5, 1);
    dup.questions.push({ ...dup.questions[0], id: 'dup' });
    expect(validateQuizForHosting(dup).errors).toContainEqual({ code: 'barrier_gap', barrierIndex: 0 });
  });

  it('allows at most 3 backups per barrier', () => {
    expect(validateQuizForHosting(makeQuiz(5, 3)).errors).toEqual([]);
    expect(validateQuizForHosting(makeQuiz(5, 4)).errors).toEqual(
      [0, 1, 2, 3, 4].map((b) => ({ code: 'too_many_backups', barrierIndex: b })),
    );
  });

  it('requires every question, backups included, to be answerable', () => {
    const base = { barrierIndex: 0, isBackup: true, timerS: 30, mediaPath: null, options: [] };
    const broken: Question[] = [
      { ...base, id: 'e1', type: 'tf', prompt: '  ', answer: { type: 'tf', value: true } },
      { ...base, id: 'e2', type: 'tf', prompt: 'ok', timerS: 4, answer: { type: 'tf', value: true } },
      {
        ...base,
        id: 'e3',
        type: 'mc',
        prompt: 'ok',
        options: [{ id: 'a', text: 'only one' }],
        answer: { type: 'mc', optionId: 'a' },
      },
      {
        ...base,
        id: 'e4',
        type: 'mc',
        prompt: 'ok',
        options: [
          { id: 'a', text: 'x' },
          { id: 'b', text: ' ' },
        ],
        answer: { type: 'mc', optionId: 'zzz' },
      },
      { ...base, id: 'e5', type: 'fill', prompt: 'ok', answer: { type: 'fill', accepted: [' '] } },
      { ...base, id: 'e6', type: 'order', prompt: 'ok', answer: { type: 'order', orders: [['one']] } },
      {
        ...base,
        id: 'e7',
        type: 'order',
        prompt: 'ok',
        answer: { type: 'order', orders: [['a', 'b'], ['a', 'c']] },
      },
    ];
    const quiz = makeQuiz(5, 0);
    // barrier 0 gets seven backups on purpose; ignore that error here
    const { errors } = validateQuizForHosting({ ...quiz, questions: [...quiz.questions, ...broken] });
    const byQuestion = errors.filter((e) => e.questionId).map((e) => `${e.questionId}:${e.code}`);
    expect(byQuestion).toEqual([
      'e1:empty_prompt',
      'e2:timer_range',
      'e3:mc_options_count',
      'e4:mc_empty_option',
      'e4:mc_no_answer',
      'e5:fill_no_answer',
      'e6:order_too_short',
      'e7:order_mismatch',
    ]);
  });
});

describe('validateQuizForHosting: review round 2', () => {
  const mcAt = (quiz: { questions: Question[] }) => quiz.questions.find((q) => q.type === 'mc')!;

  it('A4: duplicate or empty mc option ids are an error', () => {
    const dup = makeQuiz(5, 1);
    const q = mcAt(dup);
    q.options[1] = { ...q.options[1], id: q.options[0].id };
    expect(validateQuizForHosting(dup).errors).toContainEqual({
      code: 'mc_duplicate_option', barrierIndex: q.barrierIndex, questionId: q.id,
    });
    const empty = makeQuiz(5, 1);
    mcAt(empty).options[0].id = '';
    expect(codes(validateQuizForHosting(empty).errors)).toContain('mc_duplicate_option');
    expect(codes(validateQuizForHosting(makeQuiz(5, 1)).errors)).not.toContain('mc_duplicate_option');
  });

  it('A1: an accepted answer that normalises to nothing is no answer; quote style is not an order mismatch', () => {
    const quiz = makeQuiz(5, 1);
    const fill = quiz.questions.find((q) => q.type === 'fill')!;
    fill.answer = { type: 'fill', accepted: ['...'] };
    expect(codes(validateQuizForHosting(quiz).errors)).toEqual(['fill_no_answer']);
    const ok = makeQuiz(5, 1);
    const order = ok.questions.find((q) => q.type === 'order')!;
    order.answer = { type: 'order', orders: [['I', 'don\u2019t', 'know'], ['know', 'I', "don't"]] };
    expect(validateQuizForHosting(ok).errors).toEqual([]);
  });
});
