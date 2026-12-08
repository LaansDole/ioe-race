import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { Server } from 'socket.io';
import { expect, it, vi } from 'vitest';
import { toPublicQuestion } from '@ioe-race/shared';
import { makeQuiz, seededRng } from '@ioe-race/shared/testing';
import { chooseAnswer, main, runBots } from './bots';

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

it('A23: --count must be a positive integer and --accuracy within 0..1, else usage and exit code 2', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    // A dead port: an argument that slips through fails to connect instead of reaching a real server.
    const base = ['--url', 'http://127.0.0.1:1', '--pin', '123456'];
    const bad = [['--count', '0'], ['--count', '-3'], ['--count', '2.5'], ['--count', 'many'], ['--count', ''],
      ['--count', '1', '--accuracy', '1.5'], ['--count', '1', '--accuracy', '-0.1'], ['--count', '1', '--accuracy', 'high']];
    for (const args of bad) {
      error.mockClear();
      expect(await main([...base, ...args]), args.join(' ')).toBe(2);
      expect(String(error.mock.calls[0]?.[0]), args.join(' ')).toMatch(/^Usage: pnpm bots/);
    }
    // Valid numbers get as far as connecting (and failing, here).
    expect(await main([...base, '--count', '1', '--accuracy', '1'])).toBe(1);
  } finally {
    error.mockRestore();
    log.mockRestore();
  }
});

it('A23: a pause and resume while an answer is in flight does not send that answer again', async () => {
  const http = createServer();
  const io = new Server(http);
  const answers: string[] = [];
  const acks: ((ack: object) => void)[] = [];
  const [q] = makeQuiz(1, 0).questions;
  const question = { question: toPublicQuestion(q, seededRng(1)), remainingMs: 30_000, barrierIndex: 0, barrierCount: 1, raceElapsedMs: 0 };
  io.on('connection', (socket) => {
    socket.on('join', (_p, ack) => {
      ack({ ok: true, playerToken: 't', player: { id: 'p1', nickname: 'Bot 01', carIndex: 0, connected: true }, session: {} });
      socket.emit('question', question);
    });
    socket.on('answer', (p: { questionId: string }, ack) => {
      answers.push(p.questionId);
      acks.push(ack);
      // The teacher pauses and resumes before this answer is acknowledged.
      if (answers.length === 1) socket.emit('state', { status: 'running', raceElapsedMs: 0 });
    });
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    const done = runBots({ url, pin: '123456', count: 1, minDelayMs: 0, maxDelayMs: 0, seed: 1 });
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    await sleep(800); // longer than the bot's resend delay
    expect(answers).toEqual([q.id]);
    // An answer refused because the race was paused is still sent again on resume.
    acks[0]({ ok: false, error: 'not_running' });
    await sleep(50);
    io.emit('state', { status: 'running', raceElapsedMs: 0 });
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    acks[1]({ ok: true });
    io.emit('raceEnd', { results: [] });
    expect(await done).toMatchObject({ joined: 1, answers: 2, errors: [] });
  } finally {
    await io.close();
  }
});

it('C5: aborting the signal makes the bots leave a race that never ends', async () => {
  const http = createServer();
  const io = new Server(http);
  let connected = 0;
  io.on('connection', (socket) => {
    connected++;
    socket.on('disconnect', () => connected--);
    socket.on('join', (_p, ack) =>
      ack({ ok: true, playerToken: 't', player: { id: socket.id, nickname: 'Bot', carIndex: 0, connected: true }, session: {} }),
    );
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    const stop = new AbortController();
    const done = runBots({ url, pin: '123456', count: 3, signal: stop.signal });
    await vi.waitFor(() => expect(connected).toBe(3));
    stop.abort();
    expect(await done).toMatchObject({ joined: 3, finished: 0, errors: [] });
    await vi.waitFor(() => expect(connected).toBe(0));
  } finally {
    await io.close();
  }
});
