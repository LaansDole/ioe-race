import { describe, expect, it } from 'vitest';
import { grade, normalizeText } from './grading';

describe('normalizeText', () => {
  it('trims, collapses whitespace, lowercases and composes Vietnamese marks (NFC)', () => {
    expect(normalizeText('  Went   HOME ')).toBe('went home');
    // "ế" typed as e + combining circumflex + combining acute must equal the precomposed form
    expect(normalizeText('Vi\u0065\u0302\u0301t')).toBe(normalizeText('Viết'));
    expect(normalizeText('ĐẶNG')).toBe('đặng');
  });
});

describe('grade', () => {
  it('multiple choice: exact option id', () => {
    expect(grade({ type: 'mc', optionId: 'b' }, { type: 'mc', optionId: 'b' })).toBe(true);
    expect(grade({ type: 'mc', optionId: 'b' }, { type: 'mc', optionId: 'a' })).toBe(false);
  });

  it('true/false: exact boolean', () => {
    expect(grade({ type: 'tf', value: false }, { type: 'tf', value: false })).toBe(true);
    expect(grade({ type: 'tf', value: false }, { type: 'tf', value: true })).toBe(false);
  });

  it('fill: any accepted answer, case-insensitive and trimmed', () => {
    const key = { type: 'fill' as const, accepted: ['went', 'has gone'] };
    expect(grade(key, { type: 'fill', text: '  WENT ' })).toBe(true);
    expect(grade(key, { type: 'fill', text: 'Has  Gone' })).toBe(true);
  });

  it('fill: wrong text, empty text and an empty accepted list are all wrong', () => {
    const key = { type: 'fill' as const, accepted: ['went'] };
    expect(grade(key, { type: 'fill', text: 'goed' })).toBe(false);
    expect(grade(key, { type: 'fill', text: '   ' })).toBe(false);
    expect(grade({ type: 'fill', accepted: [] }, { type: 'fill', text: '' })).toBe(false);
    expect(grade({ type: 'fill', accepted: ['', ' '] }, { type: 'fill', text: '' })).toBe(false);
  });

  it('order: the exact sequence, or any other accepted sequence', () => {
    const key = {
      type: 'order' as const,
      orders: [
        ['Yesterday', 'I', 'went', 'home'],
        ['I', 'went', 'home', 'Yesterday'],
      ],
    };
    expect(grade(key, { type: 'order', words: ['Yesterday', 'I', 'went', 'home'] })).toBe(true);
    expect(grade(key, { type: 'order', words: ['I', 'went', 'home', 'Yesterday'] })).toBe(true);
  });

  it('order: a different sequence, a shorter sequence and an empty submission are wrong', () => {
    const key = { type: 'order' as const, orders: [['I', 'went', 'home']] };
    expect(grade(key, { type: 'order', words: ['went', 'I', 'home'] })).toBe(false);
    expect(grade(key, { type: 'order', words: ['I', 'went'] })).toBe(false);
    expect(grade(key, { type: 'order', words: [] })).toBe(false);
    expect(grade({ type: 'order', orders: [[]] }, { type: 'order', words: [] })).toBe(false);
  });

  it('an answer of a different type than the key is wrong', () => {
    expect(grade({ type: 'tf', value: true }, { type: 'mc', optionId: 'true' })).toBe(false);
    expect(grade({ type: 'mc', optionId: 'a' }, { type: 'fill', text: 'a' })).toBe(false);
  });
});

describe('normalizeText: punctuation and Vietnamese tone placement (review A1, A2)', () => {
  it('A1: curly and straight apostrophes, quotes and dashes grade the same in both directions', () => {
    expect(grade({ type: 'fill', accepted: ['don\u2019t'] }, { type: 'fill', text: "don't" })).toBe(true);
    expect(grade({ type: 'fill', accepted: ["don't"] }, { type: 'fill', text: 'don\u2019t' })).toBe(true);
    for (const q of ['\u2018', '\u02BC', '\u2032', '\u0060', '\u00B4']) {
      expect(normalizeText(`it${q}s`), q).toBe("it's");
    }
    expect(normalizeText('\u201Chi\u201D')).toBe('"hi"');
    expect(normalizeText('well\u2013known well\u2014known')).toBe('well-known well-known');
    const order = { type: 'order' as const, orders: [['I', 'don\u2019t', 'know']] };
    expect(grade(order, { type: 'order', words: ['I', "don't", 'know'] })).toBe(true);
  });

  it('A2a: trailing end punctuation on either side does not make an answer wrong', () => {
    expect(grade({ type: 'fill', accepted: ['apple'] }, { type: 'fill', text: 'apple.' })).toBe(true);
    expect(grade({ type: 'fill', accepted: ['apple.'] }, { type: 'fill', text: 'apple' })).toBe(true);
    expect(grade({ type: 'fill', accepted: ['Really?!'] }, { type: 'fill', text: 'really ;:,' })).toBe(true);
    // Punctuation inside the answer still counts.
    expect(grade({ type: 'fill', accepted: ['3.5'] }, { type: 'fill', text: '35' })).toBe(false);
    expect(grade({ type: 'fill', accepted: ['apple'] }, { type: 'fill', text: '.' })).toBe(false);
  });

  it('A2b: old and new Vietnamese tone placement on oa/oe/uy are the same answer (canonical: old style)', () => {
    expect(normalizeText('hoà')).toBe('hòa');
    expect(normalizeText('Thuý')).toBe('thúy');
    expect(normalizeText('hoè')).toBe('hòe');
    expect(normalizeText('khoẻ')).toBe('khỏe');
    expect(grade({ type: 'fill', accepted: ['hòa bình'] }, { type: 'fill', text: 'Hoà bình' })).toBe(true);
    expect(grade({ type: 'fill', accepted: ['thuỷ'] }, { type: 'fill', text: 'thủy' })).toBe(true);
    // A final consonant fixes the mark on the second vowel in both styles: left alone.
    expect(normalizeText('hoàn toàn')).toBe('hoàn toàn');
    expect(normalizeText('thuyền')).toBe('thuyền');
  });
});
