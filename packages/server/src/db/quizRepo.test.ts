import type { Question, QuizInput } from '@ioe-race/shared';
import { DEFAULT_SETTINGS } from '@ioe-race/shared';
import { makeQuiz } from '@ioe-race/shared/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from './open';
import { createQuizRepo, type QuizRepo } from './quizRepo';

let db: Db;
let repo: QuizRepo;
let clock: number;

beforeEach(() => {
  db = openDb(':memory:');
  clock = 1000;
  repo = createQuizRepo(db, () => clock++);
});

function fixtureInput(barriers = 5, backups = 1): QuizInput {
  return { title: 'Ôn tập Unit 3', ...makeQuiz(barriers, backups) };
}

/** Everything about a question except its ids. */
const shape = (q: QuizInput['questions'][number]) => ({
  barrierIndex: q.barrierIndex,
  isBackup: q.isBackup,
  type: q.type,
  prompt: q.prompt,
  timerS: q.timerS,
  mediaPath: q.mediaPath,
  options: q.options.map((o) => o.text),
});

const correctOptionText = (q: QuizInput['questions'][number]) => {
  const answer = q.answer;
  return answer.type === 'mc' ? q.options.find((o) => o.id === answer.optionId)?.text : null;
};

describe('quizRepo', () => {
  it('create makes an empty quiz with default settings', () => {
    const quiz = repo.create('Lớp 10A1');
    expect(quiz).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{16}$/),
      title: 'Lớp 10A1',
      settings: DEFAULT_SETTINGS,
      questions: [],
      createdAt: 1000,
      updatedAt: 1000,
    });
    expect(repo.get(quiz.id)).toEqual(quiz);
    expect(repo.get('missing')).toBeNull();
  });

  it('createFromInput regenerates every id, remaps mc answers and keeps order and content', () => {
    const input = fixtureInput(5, 1);
    input.questions[0].prompt = 'Chọn đáp án đúng: “Hà Nội” là thủ đô của nước nào?';
    const quiz = repo.createFromInput(input);

    expect(quiz.questions.map(shape)).toEqual(input.questions.map(shape));
    expect(quiz.questions.map(correctOptionText)).toEqual(input.questions.map(correctOptionText));
    const oldIds = new Set(input.questions.flatMap((q) => [q.id, ...q.options.map((o) => o.id)]));
    const newIds = quiz.questions.flatMap((q) => [q.id, ...q.options.map((o) => o.id)]);
    expect(newIds.some((id) => oldIds.has(id))).toBe(false);
    expect(new Set(quiz.questions.map((q) => q.id)).size).toBe(10);
    expect(repo.get(quiz.id)).toEqual(quiz);
  });

  it('replace keeps known question ids, gives new questions new ids and bumps updatedAt', () => {
    const quiz = repo.createFromInput(fixtureInput(5, 0));
    const [first, ...rest] = quiz.questions;
    const added: QuizInput['questions'][number] = { ...first, id: undefined, prompt: 'Câu mới' };
    const next = repo.replace(quiz.id, {
      title: 'Đã sửa',
      settings: { ...quiz.settings, penaltyS: 10 },
      questions: [...rest, added],
    })!;

    expect(next.title).toBe('Đã sửa');
    expect(next.settings.penaltyS).toBe(10);
    expect(next.questions.slice(0, 4).map((q) => q.id)).toEqual(rest.map((q) => q.id));
    expect(next.questions[4].prompt).toBe('Câu mới');
    expect(next.questions[4].id).toMatch(/^[0-9a-f]{16}$/);
    expect(next.createdAt).toBe(quiz.createdAt);
    expect(next.updatedAt).toBeGreaterThan(quiz.updatedAt);
    expect(repo.replace('missing', fixtureInput())).toBeNull();
  });

  it('replace never takes a question id that belongs to another quiz, or one repeated in the input', () => {
    const a = repo.createFromInput(fixtureInput(5, 0));
    const b = repo.createFromInput(fixtureInput(5, 0));
    const questions: Question[] = [...a.questions, a.questions[0]];
    const stolen = repo.replace(b.id, { title: b.title, settings: b.settings, questions })!;

    const aIds = new Set(a.questions.map((q) => q.id));
    expect(stolen.questions.some((q) => aIds.has(q.id))).toBe(false);
    expect(new Set(stolen.questions.map((q) => q.id)).size).toBe(6);
    expect(repo.get(a.id)!.questions).toEqual(a.questions);
  });

  it('list returns summaries newest first with barrier and question counts', () => {
    const a = repo.createFromInput(fixtureInput(6, 1)); // updatedAt 1000
    const b = repo.create('Trống'); // 1001
    repo.replace(a.id, { title: a.title, settings: { ...a.settings, barrierCount: 5 }, questions: a.questions }); // 1002

    expect(repo.list()).toEqual([
      { id: a.id, title: 'Ôn tập Unit 3', barrierCount: 5, questionCount: 12, updatedAt: 1002 },
      { id: b.id, title: 'Trống', barrierCount: 0, questionCount: 0, updatedAt: 1001 },
    ]);
  });

  it('duplicate copies everything under new ids with a (bản sao) title; remove deletes and cascades', () => {
    const a = repo.createFromInput(fixtureInput(5, 1));
    const copy = repo.duplicate(a.id)!;
    expect(copy.title).toBe('Ôn tập Unit 3 (bản sao)');
    expect(copy.id).not.toBe(a.id);
    expect(copy.settings).toEqual(a.settings);
    expect(copy.questions.map(shape)).toEqual(a.questions.map(shape));
    expect(copy.questions.some((q) => a.questions.some((o) => o.id === q.id))).toBe(false);
    expect(repo.duplicate('missing')).toBeNull();

    expect(repo.remove(a.id)).toBe(true);
    expect(repo.remove(a.id)).toBe(false);
    expect(repo.get(a.id)).toBeNull();
    expect(db.prepare('SELECT COUNT(*) FROM question WHERE quiz_id = ?').pluck().get(a.id)).toBe(0);
    expect(repo.get(copy.id)!.questions).toHaveLength(10);
  });
});

describe('review A4: option ids on import', () => {
  it('gives every option its own id even when the input repeats one; the answer follows the first match', () => {
    const repo = createQuizRepo(openDb(':memory:'), () => 1);
    const quiz = repo.createFromInput({
      title: 'Dupes',
      settings: { raceLimitS: 600, penaltyS: 5, barrierCount: null },
      questions: [{
        barrierIndex: 0, isBackup: false, type: 'mc', prompt: 'Pick', timerS: 30, mediaPath: null,
        options: [{ id: 'x', text: 'one' }, { id: 'x', text: 'two' }, { id: '', text: 'three' }],
        answer: { type: 'mc', optionId: 'x' },
      }],
    });
    const q = quiz.questions[0];
    expect(new Set(q.options.map((o) => o.id)).size).toBe(3);
    expect(q.options.every((o) => o.id !== '')).toBe(true);
    expect(q.answer).toEqual({ type: 'mc', optionId: q.options[0].id });
  });
});
