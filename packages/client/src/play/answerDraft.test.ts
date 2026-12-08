import { describe, expect, it } from 'vitest';
import { orderValue, promptParts, toggleChip } from './answerDraft';

describe('answer drafts', () => {
  it('appends a tray chip and sends a rail chip back, keeping duplicate words distinct', () => {
    // chips: ['the', 'cat', 'the']
    let rail = toggleChip([], 2);
    rail = toggleChip(rail, 0);
    expect(rail).toEqual([2, 0]);
    expect(toggleChip(rail, 2)).toEqual([0]);
  });

  it('has no word-order answer until every chip is on the rail', () => {
    const chips = ['to', 'school', 'I', 'go'];
    expect(orderValue(chips, [2, 3, 0])).toBeNull();
    expect(orderValue(chips, [2, 3, 0, 1])).toEqual({ type: 'order', words: ['I', 'go', 'to', 'school'] });
  });

  it('splits a prompt on runs of three or more underscores', () => {
    expect(promptParts('She ___ to school.')).toEqual([
      { kind: 'text', text: 'She ' },
      { kind: 'blank' },
      { kind: 'text', text: ' to school.' },
    ]);
    expect(promptParts('No blank here')).toEqual([{ kind: 'text', text: 'No blank here' }]);
  });
});
