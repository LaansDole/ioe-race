import type { AnswerInput } from '@ioe-race/shared';

/** Tap on a tray chip appends it to the rail; tap on a rail chip sends it back. Chips are tracked by index. */
export function toggleChip(rail: readonly number[], chip: number): number[] {
  return rail.includes(chip) ? rail.filter((c) => c !== chip) : [...rail, chip];
}

/** A word-order answer exists only once every chip is on the rail. */
export function orderValue(chips: readonly string[], rail: readonly number[]): AnswerInput | null {
  return chips.length > 0 && rail.length === chips.length ? { type: 'order', words: rail.map((i) => chips[i]) } : null;
}

export type PromptPart = { kind: 'text'; text: string } | { kind: 'blank' };

/** A run of 3+ underscores in a prompt is the blank, drawn as a 3ch ink underline. */
export function promptParts(prompt: string): PromptPart[] {
  return prompt
    .split(/(_{3,})/)
    .filter((s) => s !== '')
    .map((s): PromptPart => (/^_{3,}$/.test(s) ? { kind: 'blank' } : { kind: 'text', text: s }));
}
