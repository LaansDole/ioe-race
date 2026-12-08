import { expect, it } from 'vitest';
import { toPublicQuestion } from '@ioe-race/shared';
import { makeQuiz, seededRng } from '@ioe-race/shared/testing';
import { chooseAnswer } from './bots';

it('chooseAnswer finds the keyed answer by prompt and option text, and a wrong one on request', () => {
  const rng = seededRng(3);
  const [mc, tf, fill, order] = makeQuiz(4, 0).questions;
  // The server regenerates ids, so the bot must not rely on them: give the public mc question new option ids.
  const pubMc = { ...toPublicQuestion(mc, rng), options: mc.options.map((o, i) => ({ id: `new-${i}`, text: o.text })) };
  const rightText = mc.options.find((o) => mc.answer.type === 'mc' && o.id === mc.answer.optionId)!.text;
  const rightId = pubMc.options.find((o) => o.text === rightText)!.id;
  expect(chooseAnswer(pubMc, mc, true, rng)).toEqual({ type: 'mc', optionId: rightId });
  expect(chooseAnswer(pubMc, mc, false, rng)).not.toEqual({ type: 'mc', optionId: rightId });
  expect(chooseAnswer(toPublicQuestion(tf, rng), tf, true, rng)).toEqual({ type: 'tf', value: true });
  expect(chooseAnswer(toPublicQuestion(tf, rng), tf, false, rng)).toEqual({ type: 'tf', value: false });
  expect(chooseAnswer(toPublicQuestion(fill, rng), fill, true, rng)).toEqual({ type: 'fill', text: 'SECRET-q2' });
  const pubOrder = toPublicQuestion(order, rng);
  expect(chooseAnswer(pubOrder, order, true, rng)).toEqual({ type: 'order', words: ['q3-one', 'q3-two', 'q3-three'] });
  expect(chooseAnswer(pubOrder, order, false, rng)).toEqual({ type: 'order', words: pubOrder.chips });
  expect(chooseAnswer(pubOrder, undefined, true, rng)).toEqual({ type: 'order', words: pubOrder.chips });
});
