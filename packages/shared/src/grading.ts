import type { AnswerInput, AnswerKey } from './types';

/** NFC-compose, trim, collapse inner whitespace, lowercase. */
export function normalizeText(s: string): string {
  return s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Server-side grading. Never throws; anything malformed is simply wrong. */
export function grade(key: AnswerKey, input: AnswerInput): boolean {
  switch (key.type) {
    case 'mc':
      return input.type === 'mc' && key.optionId !== '' && input.optionId === key.optionId;
    case 'tf':
      return input.type === 'tf' && input.value === key.value;
    case 'fill': {
      if (input.type !== 'fill') return false;
      const given = normalizeText(input.text);
      if (given === '') return false;
      return key.accepted.some((a) => normalizeText(a) === given);
    }
    case 'order': {
      if (input.type !== 'order' || input.words.length === 0) return false;
      const given = input.words.map(normalizeText);
      return key.orders.some(
        (order) => order.length === given.length && order.every((w, i) => normalizeText(w) === given[i]),
      );
    }
  }
}
