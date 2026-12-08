import {
  DEFAULT_SETTINGS,
  DEFAULT_TIMER_S,
  newId,
  quizInputSchema,
  type Question,
  type QuizInput,
} from '@ioe-race/shared';
import Papa from 'papaparse';
import { DEFAULT_QUIZ_TITLE } from '../db/quizRepo';

export type ImportIssueCode =
  | 'empty'
  | 'missing_column'
  | 'bad_type'
  | 'empty_prompt'
  | 'bad_options'
  | 'bad_answer'
  | 'ambiguous_answer'
  | 'bad_timer'
  | 'orphan_backup'
  | 'bad_json'
  | 'too_large';

export interface ImportIssue {
  /** 1-based data row (header excluded, blank rows counted); 0 for the whole file. */
  row: number;
  code: ImportIssueCode;
}

export type ImportResult = { ok: true; quiz: QuizInput } | { ok: false; issues: ImportIssue[] };

const REQUIRED_COLUMNS = ['type', 'prompt', 'options', 'answer', 'timer'];
const TYPES: ReadonlySet<string> = new Set(['mc', 'tf', 'fill', 'order']);
const BACKUP_MARKS: ReadonlySet<string> = new Set(['1', 'true', 'x', 'yes']);
const TF_VALUES: ReadonlyMap<string, boolean> = new Map([
  ['true', true],
  ['t', true],
  ['đúng', true],
  ['false', false],
  ['f', false],
  ['sai', false],
]);

type Parsed = Pick<Question, 'options' | 'answer'>;

const clean = (s: string | undefined): string => (s ?? '').normalize('NFC').trim();
const splitList = (s: string, separator: string | RegExp): string[] =>
  s
    .split(separator)
    .map((x) => x.trim())
    .filter((x) => x !== '');
const fail = (row: number, code: ImportIssueCode): ImportResult => ({ ok: false, issues: [{ row, code }] });

function parseAnswer(type: Question['type'], optionsCell: string, answerCell: string): Parsed | ImportIssueCode {
  switch (type) {
    case 'mc': {
      const texts = splitList(optionsCell, '|');
      if (texts.length < 2 || texts.length > 4) return 'bad_options';
      const options = texts.map((text) => ({ id: newId(), text }));
      const position = /^\d+$/.test(answerCell) ? Number(answerCell) : 0;
      const byPosition = position >= 1 && position <= options.length ? options[position - 1] : undefined;
      const byText = options.filter((o) => o.text === answerCell);
      // "3|2|1" with answer "1": the first option, or the option that reads 1? Ask instead of guessing.
      if (byPosition && byText.length === 1 && byText[0] !== byPosition) return 'ambiguous_answer';
      const chosen = byPosition ?? byText[0];
      return chosen ? { options, answer: { type: 'mc', optionId: chosen.id } } : 'bad_answer';
    }
    case 'tf': {
      const value = TF_VALUES.get(answerCell.toLowerCase());
      return value === undefined ? 'bad_answer' : { options: [], answer: { type: 'tf', value } };
    }
    case 'fill': {
      const accepted = splitList(answerCell, '|');
      return accepted.length === 0 ? 'bad_answer' : { options: [], answer: { type: 'fill', accepted } };
    }
    case 'order': {
      const separator = answerCell.includes('|') ? '|' : /\s+/;
      const orders = splitList(answerCell, ';;').map((alternative) => splitList(alternative, separator));
      return orders.length === 0 || orders.some((o) => o.length < 2)
        ? 'bad_answer'
        : { options: [], answer: { type: 'order', orders } };
    }
  }
}

function parseCsv(text: string, title: string | undefined): ImportResult {
  const headerLine = text.split(/\r?\n/, 1)[0];
  const delimiter = headerLine.includes('\t') ? '\t' : headerLine.includes(',') ? ',' : ';';
  const [header = [], ...rows] = Papa.parse<string[]>(text, { delimiter }).data;
  const column = new Map(header.map((name, i) => [clean(name).toLowerCase(), i]));
  if (REQUIRED_COLUMNS.some((name) => !column.has(name))) return fail(0, 'missing_column');
  const cell = (row: string[], name: string) => clean(row[column.get(name) ?? -1]);

  const issues: ImportIssue[] = [];
  const questions: QuizInput['questions'] = [];
  let barrier = -1;
  rows.forEach((cells, i) => {
    if (cells.every((c) => clean(c) === '')) return;
    const row = i + 1;
    const before = issues.length;

    const isBackup = BACKUP_MARKS.has(cell(cells, 'backup').toLowerCase());
    if (isBackup && barrier < 0) issues.push({ row, code: 'orphan_backup' });
    if (!isBackup) barrier++;

    const type = cell(cells, 'type').toLowerCase();
    if (!TYPES.has(type)) {
      issues.push({ row, code: 'bad_type' });
      return;
    }
    const prompt = cell(cells, 'prompt');
    if (prompt === '') issues.push({ row, code: 'empty_prompt' });
    const timerCell = cell(cells, 'timer');
    const timerS = timerCell === '' ? DEFAULT_TIMER_S : Number(timerCell);
    if (!Number.isInteger(timerS) || timerS < 5 || timerS > 300) issues.push({ row, code: 'bad_timer' });
    const parsed = parseAnswer(type as Question['type'], cell(cells, 'options'), cell(cells, 'answer'));
    if (typeof parsed === 'string') issues.push({ row, code: parsed });

    if (issues.length > before || typeof parsed === 'string') return;
    questions.push({
      barrierIndex: barrier,
      isBackup,
      type: type as Question['type'],
      prompt,
      ...parsed,
      timerS,
      mediaPath: null,
    });
  });

  if (issues.length > 0) return { ok: false, issues };
  if (questions.length === 0) return fail(0, 'empty');
  const quiz: QuizInput = { title: title?.trim() || DEFAULT_QUIZ_TITLE, settings: { ...DEFAULT_SETTINGS }, questions };
  return quizInputSchema.safeParse(quiz).success ? { ok: true, quiz } : fail(0, 'too_large');
}

function parseJson(text: string, title: string | undefined): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail(0, 'bad_json');
  }
  const parsed = quizInputSchema.safeParse(data);
  if (!parsed.success) return fail(0, 'bad_json');
  return {
    ok: true,
    quiz: { ...parsed.data, title: title?.trim() || parsed.data.title.trim() || DEFAULT_QUIZ_TITLE },
  };
}

export function parseImport(format: 'csv' | 'json', text: string, title?: string): ImportResult {
  const body = text.replace(/^\uFEFF/, '');
  if (body.trim() === '') return fail(0, 'empty');
  return format === 'json' ? parseJson(body, title) : parseCsv(body, title);
}
