import type { AnswerInput, AnswerKey } from './types';

const TONED = { a: 'àáảãạ', e: 'èéẻẽẹ', y: 'ỳýỷỹỵ', o: 'òóỏõọ', u: 'ùúủũụ' };

/**
 * Vietnamese writes the tone of an open oa/oe/uy syllable in two places: old style
 * on the first vowel (hòa, khỏe, thúy), new style on the second (hoà, khoẻ, thuý).
 * Canonical form here: old style. Only the end of a word is touched; with a final
 * consonant (hoàn, thuyền) both styles already agree.
 */
function oldStyleTones(s: string): string {
  return s.replace(/o([àáảãạèéẻẽẹ])(?!\p{L})|u([ỳýỷỹỵ])(?!\p{L})/gu, (_m, afterO?: string, afterU?: string) => {
    if (afterU) return TONED.u[TONED.y.indexOf(afterU)] + 'y';
    const base = TONED.a.includes(afterO!) ? 'a' : 'e';
    return TONED.o[TONED[base].indexOf(afterO!)] + base;
  });
}

/**
 * The one text comparison form, for grading and for quiz validation: NFC, lowercase,
 * whitespace collapsed, typographic apostrophes/quotes/dashes folded to ASCII (phones
 * insert them), old-style Vietnamese tone placement, trailing end punctuation dropped.
 */
export function normalizeText(s: string): string {
  const folded = s
    .normalize('NFC')
    .replace(/[\u2018\u2019\u02BC\u2032\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/[\s.!?,;:]+$/, '')
    .trim();
  return oldStyleTones(folded);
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
