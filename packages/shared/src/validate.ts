import { normalizeText } from './grading';
import type { Issue, Question, QuizSettings } from './types';

function sameMultiset(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.map(normalizeText).sort().join('\u0000') === b.map(normalizeText).sort().join('\u0000');
}

function questionIssues(q: Question): Issue[] {
  const at = { barrierIndex: q.barrierIndex, questionId: q.id };
  const issues: Issue[] = [];
  if (q.prompt.trim() === '') issues.push({ code: 'empty_prompt', ...at });
  if (!Number.isInteger(q.timerS) || q.timerS < 5 || q.timerS > 300) issues.push({ code: 'timer_range', ...at });
  switch (q.answer.type) {
    case 'mc': {
      const key = q.answer.optionId;
      if (q.options.length < 2 || q.options.length > 4) issues.push({ code: 'mc_options_count', ...at });
      if (q.options.some((o) => o.text.trim() === '')) issues.push({ code: 'mc_empty_option', ...at });
      if (q.options.length >= 2 && !q.options.some((o) => o.id === key)) {
        issues.push({ code: 'mc_no_answer', ...at });
      }
      const ids = q.options.map((o) => o.id);
      if (ids.includes('') || new Set(ids).size !== ids.length) issues.push({ code: 'mc_duplicate_option', ...at });
      break;
    }
    case 'tf':
      break;
    case 'fill':
      if (!q.answer.accepted.some((a) => normalizeText(a) !== '')) issues.push({ code: 'fill_no_answer', ...at });
      break;
    case 'order': {
      const orders = q.answer.orders;
      if (orders.length === 0 || orders[0].length < 2 || orders.some((o) => o.some((w) => w.trim() === ''))) {
        issues.push({ code: 'order_too_short', ...at });
      } else if (orders.some((o) => !sameMultiset(o, orders[0]))) {
        issues.push({ code: 'order_mismatch', ...at });
      }
      break;
    }
  }
  return issues;
}

/**
 * Everything that must be true before a quiz can be hosted (spec sections 4 and 6).
 * Order of the returned errors: settings, structure by barrier, then per question in input order.
 */
export function validateQuizForHosting(quiz: {
  settings: QuizSettings;
  questions: readonly Question[];
}): { errors: Issue[]; warnings: Issue[] } {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const { settings, questions } = quiz;

  const primaries = questions.filter((q) => !q.isBackup);
  const barriers = primaries.reduce((max, q) => Math.max(max, q.barrierIndex + 1), 0);

  if (settings.raceLimitS < 60 || settings.raceLimitS > 3600) errors.push({ code: 'race_limit_range' });
  if (settings.penaltyS < 0 || settings.penaltyS > 60) errors.push({ code: 'penalty_range' });
  if (settings.barrierCount !== null && (settings.barrierCount < 5 || settings.barrierCount > barriers)) {
    errors.push({ code: 'barrier_count_range' });
  }

  if (barriers < 5) errors.push({ code: 'too_few_barriers' });
  if (barriers > 30) errors.push({ code: 'too_many_barriers' });

  for (let b = 0; b < barriers; b++) {
    if (primaries.filter((q) => q.barrierIndex === b).length !== 1) {
      errors.push({ code: 'barrier_gap', barrierIndex: b });
    }
    const backups = questions.filter((q) => q.isBackup && q.barrierIndex === b).length;
    if (backups > 3) errors.push({ code: 'too_many_backups', barrierIndex: b });
    if (backups === 0) warnings.push({ code: 'no_backups', barrierIndex: b });
  }

  for (const q of questions) errors.push(...questionIssues(q));
  return { errors, warnings };
}
