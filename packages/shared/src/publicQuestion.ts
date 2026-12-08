import { normalizeText } from './grading';
import type { PublicQuestion, Question } from './types';

/** Fisher-Yates on a copy. */
export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Compared the way grade() compares, so chips that differ only by case never arrive already correct. */
function sameSequence(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((w, i) => normalizeText(w) === normalizeText(b[i]));
}

/** Shuffle the first accepted order until the result is not itself an accepted order. */
function scramble(orders: readonly string[][], rng: () => number): string[] {
  const words = orders[0] ?? [];
  const isAccepted = (chips: string[]) => orders.some((o) => sameSequence(o, chips));
  let chips = shuffle(words, rng);
  for (let tries = 0; tries < 20 && isAccepted(chips); tries++) chips = shuffle(words, rng);
  if (isAccepted(chips) && words.length > 1) {
    // Deterministic last resort: rotate by one. If even that is accepted, every
    // arrangement is correct and there is nothing to hide.
    const rotated = [...words.slice(1), words[0]];
    if (!isAccepted(rotated)) chips = rotated;
  }
  return chips;
}

/**
 * The ONLY way question content may be sent to a student device.
 * Builds a new object field by field; never spreads `q`.
 */
export function toPublicQuestion(q: Question, rng: () => number): PublicQuestion {
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    options: q.type === 'mc' ? shuffle(q.options, rng).map((o) => ({ id: o.id, text: o.text })) : [],
    chips: q.answer.type === 'order' ? scramble(q.answer.orders, rng) : [],
    timerS: q.timerS,
    mediaPath: q.mediaPath,
  };
}
