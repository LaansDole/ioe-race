import { quizInputSchema, type Question, type Quiz } from '@ioe-race/shared';
import { makeQuiz } from '@ioe-race/shared/testing';
import { describe, expect, it } from 'vitest';
import {
  editorReducer,
  fromQuiz,
  initEditor,
  MAX_BARRIERS,
  toQuizInput,
  type EditorAction,
  type EditorState,
  type QuestionRef,
} from './editorState';

const quizOf = (barriers = 5, backups = 1, questions?: Question[]): Quiz => {
  const made = makeQuiz(barriers, backups);
  return { id: 'z1', title: 'Unit 3', createdAt: 0, updatedAt: 0, settings: made.settings, questions: questions ?? made.questions };
};
const P = (barrier: number): QuestionRef => ({ barrier, backup: null });
const B = (barrier: number, backup: number): QuestionRef => ({ barrier, backup });
const run = (state: EditorState, ...actions: EditorAction[]) => actions.reduce(editorReducer, state);
const input = (state: EditorState) => toQuizInput(state.draft);
const byId = (state: EditorState, id: string) => input(state).questions.find((q) => q.id === id)!;

describe('fromQuiz and toQuizInput', () => {
  it('groups questions into barriers with one main question and ordered backups', () => {
    const s = initEditor(quizOf(3, 2));
    expect(s.revision).toBe(0);
    expect(s.draft.title).toBe('Unit 3');
    expect(s.draft.settings).toEqual({ raceLimitMin: '10', penaltyS: '5', barrierCount: '' });
    expect(s.draft.barriers.map((b) => b.primary.id)).toEqual(['q0', 'q1', 'q2']);
    expect(s.draft.barriers[1].backups.map((q) => q.id)).toEqual(['q1b0', 'q1b1']);
  });

  it('round-trips a quiz of every question type unchanged', () => {
    const quiz = quizOf(5, 2);
    expect(toQuizInput(fromQuiz(quiz))).toEqual({
      title: quiz.title,
      settings: quiz.settings,
      questions: quiz.questions,
    });
  });

  it('round-trips multi-word chips through the order textarea using |', () => {
    const questions = makeQuiz(5, 0).questions;
    questions[3] = {
      ...questions[3],
      answer: { type: 'order', orders: [['in the morning', 'I', 'run'], ['I', 'run', 'in the morning']] },
    };
    const draft = fromQuiz(quizOf(5, 0, questions));
    expect(draft.barriers[3].primary.order).toBe('in the morning | I | run\nI | run | in the morning');
    expect(toQuizInput(draft).questions[3].answer).toEqual(questions[3].answer);
  });

  it('promotes a backup when a barrier has no main question and closes index gaps', () => {
    const questions = makeQuiz(3, 1)
      .questions.filter((q) => q.id !== 'q1')
      .map((q) => (q.barrierIndex === 2 ? { ...q, barrierIndex: 4 } : q));
    const s = initEditor(quizOf(3, 1, questions));
    expect(s.draft.barriers.map((b) => b.primary.id)).toEqual(['q0', 'q1b0', 'q2']);
    expect(s.draft.barriers[1].backups).toEqual([]);
    expect(byId(s, 'q1b0')).toMatchObject({ barrierIndex: 1, isBackup: false });
    expect(byId(s, 'q2b0')).toMatchObject({ barrierIndex: 2, isBackup: true });
  });
});

describe('editorReducer: barriers and backups', () => {
  it('addBarrier appends a blank multiple-choice main question, up to 30 barriers', () => {
    const s = run(initEditor(quizOf(5, 0)), { type: 'addBarrier' });
    expect(s.revision).toBe(1);
    expect(s.draft.barriers).toHaveLength(6);
    const q = s.draft.barriers[5].primary;
    expect(q).toMatchObject({ type: 'mc', prompt: '', timer: '30', correctOptionId: null, mediaPath: null });
    expect(q.options.map((o) => o.text)).toEqual(['', '', '', '']);
    expect(new Set(q.options.map((o) => o.id)).size).toBe(4);
    expect(s.draft.barriers[5].backups).toEqual([]);

    const full = initEditor(quizOf(MAX_BARRIERS, 0));
    expect(editorReducer(full, { type: 'addBarrier' })).toBe(full);
  });

  it('moveBarrier and deleteBarrier renumber barrier indexes', () => {
    const start = initEditor(quizOf(5, 1));
    const s = run(start, { type: 'moveBarrier', from: 0, to: 2 }, { type: 'deleteBarrier', barrier: 4 });
    expect(s.draft.barriers.map((b) => b.primary.id)).toEqual(['q1', 'q2', 'q0', 'q3']);
    expect(byId(s, 'q0')).toMatchObject({ barrierIndex: 2, isBackup: false });
    expect(byId(s, 'q0b0')).toMatchObject({ barrierIndex: 2, isBackup: true });
    expect(editorReducer(start, { type: 'moveBarrier', from: 0, to: 5 })).toBe(start);
    expect(editorReducer(start, { type: 'moveBarrier', from: 2, to: 2 })).toBe(start);
  });

  it('addBackup stops at 3 backups and deleteBackup removes one', () => {
    const s = run(
      initEditor(quizOf(5, 1)),
      { type: 'addBackup', barrier: 0 },
      { type: 'addBackup', barrier: 0 },
      { type: 'addBackup', barrier: 0 },
    );
    expect(s.draft.barriers[0].backups).toHaveLength(3);
    expect(s.revision).toBe(2);
    const after = run(s, { type: 'deleteBackup', barrier: 0, backup: 0 });
    expect(after.draft.barriers[0].backups.map((q) => q.id)).not.toContain('q0b0');
    expect(after.draft.barriers[0].backups).toHaveLength(2);
  });
});

describe('editorReducer: questions', () => {
  it('setType resets the answer shape but keeps id, prompt and timer; the same type is a no-op', () => {
    const start = initEditor(quizOf(5, 0));
    const s = run(start, { type: 'setTimer', q: P(0), value: '45' }, { type: 'setType', q: P(0), qType: 'fill' });
    expect(s.draft.barriers[0].primary).toMatchObject({
      id: 'q0',
      type: 'fill',
      prompt: 'Choose (q0)',
      timer: '45',
      options: [],
      correctOptionId: null,
      accepted: '',
    });
    expect(byId(s, 'q0')).toMatchObject({ type: 'fill', timerS: 45, options: [], answer: { type: 'fill', accepted: [] } });
    expect(editorReducer(start, { type: 'setType', q: P(0), qType: 'mc' })).toBe(start);
  });

  it('multiple choice keeps 2 to 4 options and removing the correct option clears the answer', () => {
    const start = initEditor(quizOf(5, 0));
    expect(start.draft.barriers[0].primary.correctOptionId).toBe('q0-b');
    expect(editorReducer(start, { type: 'addOption', q: P(0) })).toBe(start);

    const s = run(
      start,
      { type: 'removeOption', q: P(0), index: 1 },
      { type: 'removeOption', q: P(0), index: 0 },
    );
    const q = s.draft.barriers[0].primary;
    expect(q.options.map((o) => o.id)).toEqual(['q0-c', 'q0-d']);
    expect(q.correctOptionId).toBeNull();
    expect(editorReducer(s, { type: 'removeOption', q: P(0), index: 0 })).toBe(s);

    const t = run(
      s,
      { type: 'addOption', q: P(0) },
      { type: 'setOption', q: P(0), index: 2, text: 'went' },
      { type: 'markCorrect', q: P(0), index: 2 },
    );
    const opts = t.draft.barriers[0].primary.options;
    expect(opts.map((o) => o.text)).toEqual(['Option c of q0', 'Option d of q0', 'went']);
    expect(byId(t, 'q0').answer).toEqual({ type: 'mc', optionId: opts[2].id });
  });

  it('true/false stores the value; accepted answers are one per line, trimmed, blanks and CRLF ignored', () => {
    const text = '  goes \r\n\n went\n';
    const s = run(
      initEditor(quizOf(5, 0)),
      { type: 'setTf', q: P(1), value: false },
      { type: 'setAccepted', q: P(2), text },
    );
    expect(byId(s, 'q1').answer).toEqual({ type: 'tf', value: false });
    expect(s.draft.barriers[2].primary.accepted).toBe(text);
    expect(byId(s, 'q2').answer).toEqual({ type: 'fill', accepted: ['goes', 'went'] });
  });

  it('orders: one per line, chips split by | when present, otherwise by whitespace', () => {
    const s = run(initEditor(quizOf(5, 1)), {
      type: 'setOrder',
      q: P(3),
      text: 'I am  a student\nI | am | a student\n\n',
    });
    expect(byId(s, 'q3').answer).toEqual({
      type: 'order',
      orders: [
        ['I', 'am', 'a', 'student'],
        ['I', 'am', 'a student'],
      ],
    });
    const backup = run(s, { type: 'setPrompt', q: B(3, 0), prompt: 'Backup prompt' });
    expect(byId(backup, 'q3b0').prompt).toBe('Backup prompt');
  });
});

describe('editorReducer: settings and saving', () => {
  it('converts minutes to raceLimitS and an empty barrier count to null', () => {
    const s = run(
      initEditor(quizOf(10, 0)),
      { type: 'setSetting', field: 'raceLimitMin', value: '15' },
      { type: 'setSetting', field: 'penaltyS', value: '10' },
      { type: 'setSetting', field: 'barrierCount', value: '8' },
    );
    expect(input(s).settings).toEqual({ raceLimitS: 900, penaltyS: 10, barrierCount: 8 });
    const t = run(
      s,
      { type: 'setSetting', field: 'barrierCount', value: '' },
      { type: 'setSetting', field: 'raceLimitMin', value: '1.5' },
    );
    expect(input(t).settings).toEqual({ raceLimitS: 90, penaltyS: 10, barrierCount: null });
  });

  it('every saved draft passes quizInputSchema: numbers clamp to its bounds, an empty timer becomes 30', () => {
    const s = run(
      initEditor(quizOf(5, 0)),
      { type: 'setTimer', q: P(0), value: '' },
      { type: 'setTimer', q: P(1), value: '99999' },
      { type: 'setSetting', field: 'raceLimitMin', value: 'abc' },
      { type: 'setSetting', field: 'penaltyS', value: '-3' },
      { type: 'setSetting', field: 'barrierCount', value: '50' },
      { type: 'addBarrier' },
    );
    const out = input(s);
    expect(byId(s, 'q0').timerS).toBe(30);
    expect(byId(s, 'q1').timerS).toBe(3600);
    expect(out.settings).toEqual({ raceLimitS: 600, penaltyS: 0, barrierCount: 30 });
    expect(out.questions[5].answer).toEqual({ type: 'mc', optionId: '' });
    expect(quizInputSchema.safeParse(out).success).toBe(true);
  });

  it('never mutates the previous state and bumps revision once per change', () => {
    const s0 = initEditor(quizOf(5, 1));
    const before = structuredClone(s0.draft);
    const s1 = run(s0, { type: 'setPrompt', q: P(0), prompt: 'x' }, { type: 'setTitle', title: 'Unit 9' });
    expect(s0.draft).toEqual(before);
    expect(s1.revision).toBe(2);
    expect(s1.draft.title).toBe('Unit 9');
    expect(editorReducer(s1, { type: 'setTitle', title: 'Unit 9' })).toBe(s1);
  });
});
