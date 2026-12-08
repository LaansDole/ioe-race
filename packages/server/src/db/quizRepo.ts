import type { McOption, Question, Quiz, QuizInput, QuizSettings, QuizSummary } from '@ioe-race/shared';
import { DEFAULT_SETTINGS, newId } from '@ioe-race/shared';
import type { Db } from './open';

/** Title used when a quiz is created or imported without one. */
export const DEFAULT_QUIZ_TITLE = 'Bộ câu hỏi mới';

export interface QuizRepo {
  /** Newest updatedAt first. */
  list(): QuizSummary[];
  get(id: string): Quiz | null;
  create(title: string): Quiz;
  /** Always regenerates question and option ids. */
  createFromInput(input: QuizInput): Quiz;
  /** Full replace; keeps given question ids where safe. */
  replace(id: string, input: QuizInput): Quiz | null;
  duplicate(id: string): Quiz | null;
  remove(id: string): boolean;
}

interface QuizRow {
  id: string;
  title: string;
  settings_json: string;
  created_at: number;
  updated_at: number;
}

interface QuestionRow {
  id: string;
  barrier_index: number;
  is_backup: number;
  type: Question['type'];
  prompt: string;
  payload_json: string;
  answer_json: string;
  timer_s: number;
  media_path: string | null;
}

interface SummaryRow {
  id: string;
  title: string;
  settings_json: string;
  updated_at: number;
  question_count: number;
  primary_count: number;
}

function toQuestion(r: QuestionRow): Question {
  return {
    id: r.id,
    barrierIndex: r.barrier_index,
    isBackup: r.is_backup === 1,
    type: r.type,
    prompt: r.prompt,
    options: (JSON.parse(r.payload_json) as { options: McOption[] }).options,
    answer: JSON.parse(r.answer_json) as Question['answer'],
    timerS: r.timer_s,
    mediaPath: r.media_path,
  };
}

/** New ids for the question and its options; an mc answer follows its option to the new id. */
function withFreshIds(q: QuizInput['questions'][number]): Question {
  // By position, not by old id: input may repeat an option id, and each option still needs its own.
  const options = q.options.map((o) => ({ id: newId(), text: o.text }));
  const key = q.answer.type === 'mc' ? q.answer.optionId : null;
  const answer: Question['answer'] =
    q.answer.type === 'mc'
      ? { type: 'mc', optionId: options[q.options.findIndex((o) => o.id === key)]?.id ?? '' }
      : q.answer;
  return { ...q, id: newId(), options, answer };
}

export function createQuizRepo(db: Db, now: () => number): QuizRepo {
  const insertQuiz = db.prepare(
    'INSERT INTO quiz (id, title, settings_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
  );
  const updateQuiz = db.prepare('UPDATE quiz SET title = ?, settings_json = ?, updated_at = ? WHERE id = ?');
  const selectQuiz = db.prepare<[string], QuizRow>('SELECT * FROM quiz WHERE id = ?');
  const selectQuestions = db.prepare<[string], QuestionRow>(
    'SELECT * FROM question WHERE quiz_id = ? ORDER BY position',
  );
  const insertQuestion = db.prepare(
    `INSERT INTO question (id, quiz_id, barrier_index, is_backup, position, type, prompt,
       payload_json, answer_json, timer_s, media_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const deleteQuestions = db.prepare('DELETE FROM question WHERE quiz_id = ?');
  const questionExists = db.prepare<[string], { id: string }>('SELECT id FROM question WHERE id = ?');
  const deleteQuiz = db.prepare('DELETE FROM quiz WHERE id = ?');
  const selectSummaries = db.prepare<[], SummaryRow>(
    `SELECT q.id, q.title, q.settings_json, q.updated_at,
       (SELECT COUNT(*) FROM question WHERE quiz_id = q.id) AS question_count,
       (SELECT COUNT(*) FROM question WHERE quiz_id = q.id AND is_backup = 0) AS primary_count
     FROM quiz q ORDER BY q.updated_at DESC, q.rowid DESC`,
  );

  function writeQuestions(quizId: string, questions: Question[]): void {
    questions.forEach((q, position) =>
      insertQuestion.run(
        q.id,
        quizId,
        q.barrierIndex,
        q.isBackup ? 1 : 0,
        position,
        q.type,
        q.prompt,
        JSON.stringify({ options: q.options }),
        JSON.stringify(q.answer),
        q.timerS,
        q.mediaPath,
      ),
    );
  }

  function get(id: string): Quiz | null {
    const row = selectQuiz.get(id);
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      settings: JSON.parse(row.settings_json) as QuizSettings,
      questions: selectQuestions.all(id).map(toQuestion),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  const createFromInput = db.transaction((input: QuizInput): Quiz => {
    const id = newId();
    const t = now();
    insertQuiz.run(id, input.title, JSON.stringify(input.settings), t, t);
    writeQuestions(id, input.questions.map(withFreshIds));
    return get(id)!;
  });

  const replace = db.transaction((id: string, input: QuizInput): Quiz | null => {
    if (!selectQuiz.get(id)) return null;
    updateQuiz.run(input.title, JSON.stringify(input.settings), now(), id);
    deleteQuestions.run(id);
    // After the delete, any id still in the table belongs to another quiz.
    const used = new Set<string>();
    const questions = input.questions.map((q): Question => {
      const keep = q.id !== undefined && q.id !== '' && !used.has(q.id) && !questionExists.get(q.id);
      const questionId = keep ? q.id! : newId();
      used.add(questionId);
      return { ...q, id: questionId };
    });
    writeQuestions(id, questions);
    return get(id);
  });

  return {
    list: () =>
      selectSummaries.all().map((r) => {
        const settings = JSON.parse(r.settings_json) as QuizSettings;
        return {
          id: r.id,
          title: r.title,
          barrierCount: Math.min(settings.barrierCount ?? r.primary_count, r.primary_count),
          questionCount: r.question_count,
          updatedAt: r.updated_at,
        };
      }),
    get,
    create: (title) => createFromInput({ title, settings: { ...DEFAULT_SETTINGS }, questions: [] }),
    createFromInput,
    replace,
    duplicate(id) {
      const quiz = get(id);
      if (!quiz) return null;
      return createFromInput({ title: `${quiz.title} (bản sao)`, settings: quiz.settings, questions: quiz.questions });
    },
    remove: (id) => deleteQuiz.run(id).changes > 0,
  };
}
