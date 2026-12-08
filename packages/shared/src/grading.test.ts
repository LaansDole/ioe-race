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
