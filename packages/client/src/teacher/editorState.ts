import { DEFAULT_SETTINGS, DEFAULT_TIMER_S, newId } from '@ioe-race/shared';
import type { McOption, Question, QuestionType, Quiz, QuizInput } from '@ioe-race/shared';

export const MAX_BARRIERS = 30;
export const MAX_BACKUPS = 3;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 4;

export interface DraftQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  /** Timer input text, seconds. */
  timer: string;
  /** Multiple choice only; empty for other types. */
  options: McOption[];
  correctOptionId: string | null;
  tfValue: boolean;
  /** Fill: textarea text, one accepted answer per line. */
  accepted: string;
  /** Word order: textarea text, one accepted order per line. */
  order: string;
  mediaPath: string | null;
}

export interface DraftBarrier {
  key: string;
  primary: DraftQuestion;
  backups: DraftQuestion[];
}

/** Input texts; raceLimitMin is minutes, barrierCount '' means "every barrier". */
export interface DraftSettings {
  raceLimitMin: string;
  penaltyS: string;
  barrierCount: string;
}

export interface EditorDraft {
  title: string;
  settings: DraftSettings;
  barriers: DraftBarrier[];
}

export interface EditorState {
  draft: EditorDraft;
  /** +1 per change; the page compares it with the last saved revision. */
  revision: number;
}

/** backup null = the barrier's main question. */
export interface QuestionRef {
  barrier: number;
  backup: number | null;
}

export type EditorAction =
  | { type: 'restore'; draft: EditorDraft }
  | { type: 'setTitle'; title: string }
  | { type: 'setSetting'; field: keyof DraftSettings; value: string }
  | { type: 'addBarrier' }
  | { type: 'deleteBarrier'; barrier: number }
  | { type: 'moveBarrier'; from: number; to: number }
  | { type: 'addBackup'; barrier: number }
  | { type: 'deleteBackup'; barrier: number; backup: number }
  | { type: 'setType'; q: QuestionRef; qType: QuestionType }
  | { type: 'setPrompt'; q: QuestionRef; prompt: string }
  | { type: 'setTimer'; q: QuestionRef; value: string }
  | { type: 'setOption'; q: QuestionRef; index: number; text: string }
  | { type: 'addOption'; q: QuestionRef }
  | { type: 'removeOption'; q: QuestionRef; index: number }
  | { type: 'markCorrect'; q: QuestionRef; index: number }
  | { type: 'setTf'; q: QuestionRef; value: boolean }
  | { type: 'setAccepted'; q: QuestionRef; text: string }
  | { type: 'setOrder'; q: QuestionRef; text: string };

export function questionKey(ref: QuestionRef): string {
  return ref.backup === null ? `${ref.barrier}-p` : `${ref.barrier}-b${ref.backup}`;
}

export function blankQuestion(type: QuestionType = 'mc', id: string = newId()): DraftQuestion {
  return {
    id,
    type,
    prompt: '',
    timer: String(DEFAULT_TIMER_S),
    options: type === 'mc' ? Array.from({ length: MAX_OPTIONS }, () => ({ id: newId(), text: '' })) : [],
    correctOptionId: null,
    tfValue: true,
    accepted: '',
    order: '',
    mediaPath: null,
  };
}

// Limits of quizInputSchema (packages/shared/src/schemas.ts); the editor refuses input beyond them.
export const MAX_PROMPT = 1000;
const MAX_FILL_LINES = 20;
const MAX_FILL_CHARS = 200;
const MAX_ORDER_LINES = 10;
const MAX_ORDER_CHIPS = 40;
const MAX_CHIP_CHARS = 100;

/** Fill textarea text cut to the schema: 20 lines of 200 characters. */
export function capAccepted(text: string): string {
  return text
    .split('\n')
    .slice(0, MAX_FILL_LINES)
    .map((line) => line.slice(0, MAX_FILL_CHARS))
    .join('\n');
}

/** Word-order textarea text cut to the schema: 10 lines of 40 chips of 100 characters. Lines within it stay as typed. */
export function capOrder(text: string): string {
  return text
    .split('\n')
    .slice(0, MAX_ORDER_LINES)
    .map((line) => {
      const chips = parseOrderLine(line);
      if (chips.length <= MAX_ORDER_CHIPS && chips.every((c) => c.length <= MAX_CHIP_CHARS)) return line;
      return formatOrderLine(chips.slice(0, MAX_ORDER_CHIPS).map((c) => c.slice(0, MAX_CHIP_CHARS)));
    })
    .join('\n');
}

export function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Same rule as the import format: chips split by | if any | is present, otherwise by whitespace. */
export function parseOrderLine(line: string): string[] {
  return line.includes('|')
    ? line
        .split('|')
        .map((w) => w.trim())
        .filter(Boolean)
    : line.split(/\s+/).filter(Boolean);
}

export function formatOrderLine(words: readonly string[]): string {
  return words.some((w) => /\s/.test(w)) ? words.join(' | ') : words.join(' ');
}

function fromQuestion(q: Question): DraftQuestion {
  const answer = q.answer;
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    timer: String(q.timerS),
    options: q.options.map((o) => ({ ...o })),
    correctOptionId: answer.type === 'mc' && q.options.some((o) => o.id === answer.optionId) ? answer.optionId : null,
    tfValue: answer.type === 'tf' ? answer.value : true,
    accepted: answer.type === 'fill' ? answer.accepted.join('\n') : '',
    order: answer.type === 'order' ? answer.orders.map(formatOrderLine).join('\n') : '',
    mediaPath: q.mediaPath,
  };
}

export function fromQuiz(quiz: Quiz): EditorDraft {
  const groups = new Map<number, Question[]>();
  for (const q of quiz.questions) groups.set(q.barrierIndex, [...(groups.get(q.barrierIndex) ?? []), q]);
  const barriers = [...groups.keys()]
    .sort((a, b) => a - b)
    .map((b): DraftBarrier => {
      const questions = groups.get(b)!;
      const primary = questions.find((q) => !q.isBackup) ?? questions[0];
      return {
        key: newId(),
        primary: fromQuestion(primary),
        backups: questions.filter((q) => q !== primary).map(fromQuestion),
      };
    });
  const { raceLimitS, penaltyS, barrierCount } = quiz.settings;
  return {
    title: quiz.title,
    settings: {
      raceLimitMin: String(raceLimitS / 60),
      penaltyS: String(penaltyS),
      barrierCount: barrierCount === null ? '' : String(barrierCount),
    },
    barriers,
  };
}

/** Integer from an input text, clamped to [min, max]; null when empty or not a number. */
function toInt(text: string, min: number, max: number, scale = 1): number | null {
  const n = Number(text.trim());
  if (text.trim() === '' || !Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n * scale)));
}

function toQuestionInput(d: DraftQuestion, barrierIndex: number, isBackup: boolean): QuizInput['questions'][number] {
  const base = {
    id: d.id,
    barrierIndex,
    isBackup,
    type: d.type,
    prompt: d.prompt,
    // Bounds of quizInputSchema; the 5-300 s game rule is reported by validation.
    timerS: toInt(d.timer, 1, 3600) ?? DEFAULT_TIMER_S,
    mediaPath: d.mediaPath,
  };
  switch (d.type) {
    case 'mc':
      return { ...base, options: d.options.map((o) => ({ ...o })), answer: { type: 'mc', optionId: d.correctOptionId ?? '' } };
    case 'tf':
      return { ...base, options: [], answer: { type: 'tf', value: d.tfValue } };
    case 'fill':
      return { ...base, options: [], answer: { type: 'fill', accepted: parseLines(d.accepted) } };
    case 'order':
      return { ...base, options: [], answer: { type: 'order', orders: parseLines(d.order).map(parseOrderLine) } };
  }
}

export function toQuizInput(draft: EditorDraft): QuizInput {
  const s = draft.settings;
  return {
    title: draft.title,
    settings: {
      raceLimitS: toInt(s.raceLimitMin, 1, 36000, 60) ?? DEFAULT_SETTINGS.raceLimitS,
      penaltyS: toInt(s.penaltyS, 0, 3600) ?? DEFAULT_SETTINGS.penaltyS,
      barrierCount: toInt(s.barrierCount, 1, 30),
    },
    questions: draft.barriers.flatMap((b, i) => [
      toQuestionInput(b.primary, i, false),
      ...b.backups.map((q) => toQuestionInput(q, i, true)),
    ]),
  };
}

export function initEditor(quiz: Quiz): EditorState {
  return { draft: fromQuiz(quiz), revision: 0 };
}

function replaceAt<T>(list: readonly T[], index: number, item: T): T[] {
  return list.map((x, i) => (i === index ? item : x));
}

function updateBarrier(draft: EditorDraft, index: number, fn: (b: DraftBarrier) => DraftBarrier): EditorDraft {
  const barrier = draft.barriers[index];
  if (!barrier) return draft;
  const next = fn(barrier);
  return next === barrier ? draft : { ...draft, barriers: replaceAt(draft.barriers, index, next) };
}

function updateQuestion(draft: EditorDraft, ref: QuestionRef, fn: (q: DraftQuestion) => DraftQuestion): EditorDraft {
  return updateBarrier(draft, ref.barrier, (b) => {
    if (ref.backup === null) {
      const q = fn(b.primary);
      return q === b.primary ? b : { ...b, primary: q };
    }
    const old = b.backups[ref.backup];
    if (!old) return b;
    const q = fn(old);
    return q === old ? b : { ...b, backups: replaceAt(b.backups, ref.backup, q) };
  });
}

/** Returns the same object when the value does not change, so no-ops do not mark the draft dirty. */
function setField<T, K extends keyof T>(obj: T, key: K, value: T[K]): T {
  return obj[key] === value ? obj : { ...obj, [key]: value };
}

function apply(draft: EditorDraft, action: EditorAction): EditorDraft {
  switch (action.type) {
    case 'restore':
      return action.draft;
    case 'setTitle':
      return setField(draft, 'title', action.title);
    case 'setSetting': {
      const settings = setField(draft.settings, action.field, action.value);
      return settings === draft.settings ? draft : { ...draft, settings };
    }
    case 'addBarrier':
      if (draft.barriers.length >= MAX_BARRIERS) return draft;
      return { ...draft, barriers: [...draft.barriers, { key: newId(), primary: blankQuestion(), backups: [] }] };
    case 'deleteBarrier':
      if (!draft.barriers[action.barrier]) return draft;
      return { ...draft, barriers: draft.barriers.filter((_, i) => i !== action.barrier) };
    case 'moveBarrier': {
      const { from, to } = action;
      const n = draft.barriers.length;
      if (from === to || from < 0 || to < 0 || from >= n || to >= n) return draft;
      const barriers = [...draft.barriers];
      const [moved] = barriers.splice(from, 1);
      barriers.splice(to, 0, moved);
      return { ...draft, barriers };
    }
    case 'addBackup':
      return updateBarrier(draft, action.barrier, (b) =>
        b.backups.length >= MAX_BACKUPS ? b : { ...b, backups: [...b.backups, blankQuestion()] },
      );
    case 'deleteBackup':
      return updateBarrier(draft, action.barrier, (b) =>
        b.backups[action.backup] ? { ...b, backups: b.backups.filter((_, i) => i !== action.backup) } : b,
      );
    case 'setType':
      return updateQuestion(draft, action.q, (q) =>
        q.type === action.qType
          ? q
          : { ...blankQuestion(action.qType, q.id), prompt: q.prompt, timer: q.timer, mediaPath: q.mediaPath },
      );
    case 'setPrompt':
      return updateQuestion(draft, action.q, (q) => setField(q, 'prompt', action.prompt));
    case 'setTimer':
      return updateQuestion(draft, action.q, (q) => setField(q, 'timer', action.value));
    case 'setOption':
      return updateQuestion(draft, action.q, (q) => {
        const option = q.options[action.index];
        if (!option || option.text === action.text) return q;
        return { ...q, options: replaceAt(q.options, action.index, { ...option, text: action.text }) };
      });
    case 'addOption':
      return updateQuestion(draft, action.q, (q) =>
        q.type !== 'mc' || q.options.length >= MAX_OPTIONS
          ? q
          : { ...q, options: [...q.options, { id: newId(), text: '' }] },
      );
    case 'removeOption':
      return updateQuestion(draft, action.q, (q) => {
        const option = q.options[action.index];
        if (q.type !== 'mc' || !option || q.options.length <= MIN_OPTIONS) return q;
        return {
          ...q,
          options: q.options.filter((_, i) => i !== action.index),
          correctOptionId: q.correctOptionId === option.id ? null : q.correctOptionId,
        };
      });
    case 'markCorrect':
      return updateQuestion(draft, action.q, (q) => {
        const option = q.options[action.index];
        return option ? setField(q, 'correctOptionId', option.id) : q;
      });
    case 'setTf':
      return updateQuestion(draft, action.q, (q) => setField(q, 'tfValue', action.value));
    case 'setAccepted':
      return updateQuestion(draft, action.q, (q) => setField(q, 'accepted', capAccepted(action.text)));
    case 'setOrder':
      return updateQuestion(draft, action.q, (q) => setField(q, 'order', capOrder(action.text)));
  }
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const draft = apply(state.draft, action);
  return draft === state.draft ? state : { draft, revision: state.revision + 1 };
}
