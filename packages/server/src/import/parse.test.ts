import { DEFAULT_SETTINGS, type QuizInput } from '@ioe-race/shared';
import { makeQuiz } from '@ioe-race/shared/testing';
import { describe, expect, it } from 'vitest';
import { parseImport, type ImportResult } from './parse';

function quizOf(result: ImportResult): QuizInput {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.issues)}`);
  return result.quiz;
}

const HEADER = 'type,prompt,options,answer,timer';

describe('parseImport csv', () => {
  it('parses every question type with Vietnamese text, the default timer and backups', () => {
    const csv = [
      `${HEADER},backup`,
      'mc,Thủ đô của Việt Nam là?,Hà Nội|Huế|Đà Nẵng,1,20,',
      'mc,Choose the past tense of go,goes|went|gone,went,,1',
      `tf,${'Mặt trời mọc ở hướng Đông.'.normalize('NFD')},,${'Đúng'.normalize('NFD')},15,`,
      'fill,She ___ to school every day.,,goes|does go,,',
      'order,Sắp xếp thành câu đúng,,tôi | đi học | mỗi ngày ;; mỗi ngày | tôi | đi học,45,x',
    ].join('\n');
    const quiz = quizOf(parseImport('csv', csv, 'Ôn tập học kỳ I'));

    expect(quiz.title).toBe('Ôn tập học kỳ I');
    expect(quiz.settings).toEqual(DEFAULT_SETTINGS);
    expect(quiz.questions.map((q) => [q.type, q.barrierIndex, q.isBackup, q.timerS])).toEqual([
      ['mc', 0, false, 20],
      ['mc', 0, true, 30],
      ['tf', 1, false, 15],
      ['fill', 2, false, 30],
      ['order', 2, true, 45],
    ]);
    const [capital, past, sun, fill, order] = quiz.questions;
    expect(capital.prompt).toBe('Thủ đô của Việt Nam là?');
    expect(capital.options.map((o) => o.text)).toEqual(['Hà Nội', 'Huế', 'Đà Nẵng']);
    expect(capital.answer).toEqual({ type: 'mc', optionId: capital.options[0].id });
    expect(past.answer).toEqual({ type: 'mc', optionId: past.options[1].id });
    expect(sun.prompt).toBe('Mặt trời mọc ở hướng Đông.');
    expect(sun.answer).toEqual({ type: 'tf', value: true });
    expect(sun.options).toEqual([]);
    expect(fill.answer).toEqual({ type: 'fill', accepted: ['goes', 'does go'] });
    expect(order.answer).toEqual({
      type: 'order',
      orders: [
        ['tôi', 'đi học', 'mỗi ngày'],
        ['mỗi ngày', 'tôi', 'đi học'],
      ],
    });
    expect(quiz.questions.every((q) => q.mediaPath === null)).toBe(true);
  });

  it('auto-detects tab-separated text pasted from Excel or Google Sheets, with any header case', () => {
    const tsv = [
      'Type\tPrompt\tOptions\tAnswer\tTimer',
      'tf\tHà Nội, Huế và Đà Nẵng đều ở miền Bắc.\t\tsai\t',
      'mc\tHow many legs does a spider have?\t6|8|10\t8\t25',
    ].join('\n');
    const quiz = quizOf(parseImport('csv', tsv));
    expect(quiz.title).toBe('Bộ câu hỏi mới');
    expect(quiz.questions[0].prompt).toBe('Hà Nội, Huế và Đà Nẵng đều ở miền Bắc.');
    expect(quiz.questions[0].answer).toEqual({ type: 'tf', value: false });
    // "8" is not a valid position among 3 options, so it matches the option text "8".
    expect(quiz.questions[1].answer).toEqual({ type: 'mc', optionId: quiz.questions[1].options[1].id });
  });

  it('auto-detects semicolons, honours quoted cells and CRLF line ends', () => {
    const csv =
      'type;prompt;options;answer;timer\r\n' +
      'fill;"Điền vào chỗ trống; dùng thì hiện tại: He ___ a doctor.";;is|\'s;10\r\n';
    const [q] = quizOf(parseImport('csv', csv)).questions;
    expect(q.prompt).toBe('Điền vào chỗ trống; dùng thì hiện tại: He ___ a doctor.');
    expect(q.answer).toEqual({ type: 'fill', accepted: ['is', "'s"] });
    expect(q.timerS).toBe(10);
  });

  it('accepts true/false/đúng/sai/t/f in any case', () => {
    const answers = ['TRUE', 'f', 'Đúng', 'SAI', 't', 'False'];
    const csv = [HEADER, ...answers.map((a, i) => `tf,Câu ${i + 1},,${a},`)].join('\n');
    expect(quizOf(parseImport('csv', csv)).questions.map((q) => q.answer)).toEqual(
      [true, false, true, false, true, false].map((value) => ({ type: 'tf', value })),
    );
  });

  it('splits order answers on whitespace when no | is present, and on ;; for alternatives', () => {
    const csv = [HEADER, 'order,Put the words in order,,I  am a student;;a student I am,'].join('\n');
    expect(quizOf(parseImport('csv', csv)).questions[0].answer).toEqual({
      type: 'order',
      orders: [
        ['I', 'am', 'a', 'student'],
        ['a', 'student', 'I', 'am'],
      ],
    });
  });

  it('treats 1, true, x and yes as backup marks and anything else as a primary', () => {
    const marks = ['', 'X', 'yes', '', 'True', '1', '0', 'no'];
    const csv = [`${HEADER},backup`, ...marks.map((m, i) => `tf,Câu ${i + 1},,t,,${m}`)].join('\n');
    expect(quizOf(parseImport('csv', csv)).questions.map((q) => [q.barrierIndex, q.isBackup])).toEqual([
      [0, false],
      [0, true],
      [0, true],
      [1, false],
      [1, true],
      [1, true],
      [2, false],
      [3, false],
    ]);
  });

  it('reports every problem with its 1-based data row', () => {
    const csv = [
      `${HEADER},backup`,
      'tf,Câu dự phòng đầu tiên,,đúng,,1',
      'essay,Viết một đoạn văn,,,,',
      'tf,,,đúng,,',
      'mc,Chọn một,Chỉ một lựa chọn,1,,',
      'mc,Chọn một,A|B|C,4,,',
      'mc,Chọn một,A|B|C,D,,',
      'tf,Đúng hay sai?,,có lẽ,,',
      'fill,Điền từ,,,,',
      'order,Sắp xếp,,một,,',
      'tf,Hẹn giờ quá ngắn,,sai,4,',
      'tf,Hẹn giờ không phải số,,sai,abc,',
      'tf,Hẹn giờ quá dài,,sai,301,',
    ].join('\n');
    expect(parseImport('csv', csv)).toEqual({
      ok: false,
      issues: [
        { row: 1, code: 'orphan_backup' },
        { row: 2, code: 'bad_type' },
        { row: 3, code: 'empty_prompt' },
        { row: 4, code: 'bad_options' },
        { row: 5, code: 'bad_answer' },
        { row: 6, code: 'bad_answer' },
        { row: 7, code: 'bad_answer' },
        { row: 8, code: 'bad_answer' },
        { row: 9, code: 'bad_answer' },
        { row: 10, code: 'bad_timer' },
        { row: 11, code: 'bad_timer' },
        { row: 12, code: 'bad_timer' },
      ],
    });
  });

  it('skips blank lines but keeps row numbers aligned with the sheet, and ignores a UTF-8 BOM', () => {
    const csv = `\uFEFF${HEADER}\ntf,Một,,t,\n\n,,,,\ntf,,,t,\n`;
    expect(parseImport('csv', csv)).toEqual({ ok: false, issues: [{ row: 4, code: 'empty_prompt' }] });
  });

  it('reports empty, missing_column and too_large as whole-file problems', () => {
    const empty = { ok: false, issues: [{ row: 0, code: 'empty' }] };
    expect(parseImport('csv', '')).toEqual(empty);
    expect(parseImport('csv', `${HEADER}\n\n`)).toEqual(empty);
    expect(parseImport('json', '  ')).toEqual(empty);
    expect(parseImport('csv', 'type,prompt,answer\ntf,Một,t')).toEqual({
      ok: false,
      issues: [{ row: 0, code: 'missing_column' }],
    });
    const thirtyOne = [HEADER, ...Array.from({ length: 31 }, (_, i) => `tf,Câu ${i + 1},,đúng,`)].join('\n');
    expect(parseImport('csv', thirtyOne)).toEqual({ ok: false, issues: [{ row: 0, code: 'too_large' }] });
  });
});

describe('parseImport json', () => {
  it('accepts the QuizInput shape, applies the title rules and rejects anything else as bad_json', () => {
    const input: QuizInput = { title: 'Đề JSON', ...makeQuiz(5, 1) };
    expect(parseImport('json', JSON.stringify(input))).toEqual({ ok: true, quiz: input });
    expect(quizOf(parseImport('json', JSON.stringify(input), 'Tên khác')).title).toBe('Tên khác');
    expect(quizOf(parseImport('json', JSON.stringify({ ...input, title: '  ' }))).title).toBe('Bộ câu hỏi mới');

    const badJson = { ok: false, issues: [{ row: 0, code: 'bad_json' }] };
    expect(parseImport('json', '{not json')).toEqual(badJson);
    expect(parseImport('json', JSON.stringify({ title: 'Thiếu câu hỏi' }))).toEqual(badJson);
  });
});

describe('parseImport csv: review A11', () => {
  it('a numeric mc answer that is also the text of a different option is reported, not guessed', () => {
    const csv = [HEADER, 'mc,Pick,3|2|1,1,', 'mc,Pick,1|2|3,1,', 'mc,Pick,10|20|30,2,', 'mc,Pick,3|2|1,2,'].join('\n');
    expect(parseImport('csv', csv)).toEqual({ ok: false, issues: [{ row: 1, code: 'ambiguous_answer' }] });
    // Position and text agree, or the number is no option's text: still read as a position.
    const quiz = quizOf(parseImport('csv', [HEADER, 'mc,Pick,1|2|3,1,', 'mc,Pick,10|20|30,2,', 'mc,Pick,3|2|1,2,'].join('\n')));
    expect(quiz.questions.map((q) => q.options.find((o) => q.answer.type === 'mc' && o.id === q.answer.optionId)!.text)).toEqual(['1', '20', '2']);
  });
});
