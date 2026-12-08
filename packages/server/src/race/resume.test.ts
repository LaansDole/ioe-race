import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { PlayerProgress, QuestionMsg, ResumeAck, StateMsg } from '@ioe-race/shared';
import { RATE_LIMIT_MS } from '@ioe-race/shared';
import { correctAnswer } from '@ioe-race/shared/testing';
import { createTestApp, seedQuiz, type TestApp } from '../testing/testApp';
import { closeAll, connectPlayer, connectScreen, connectTeacher, emitAck, hostSession, joinAs, waitFor } from '../testing/sockets';

let ctx: TestApp;
beforeEach(async () => {
  ctx = await createTestApp();
});
afterEach(async () => {
  closeAll();
  await ctx.close();
});

it('a player who reloads mid-race resumes at the same barrier and gets the same question back', async () => {
  const quiz = seedQuiz(ctx.app, 5, 1);
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  const { sessionId, pin } = await hostSession(ctx, quiz.id);
  const screen = await connectScreen(ctx.url, sessionId);
  const teacher = await connectTeacher(ctx.url, sessionId, ctx.cookie);
  const a = await joinAs(ctx.url, pin, 'An');
  const id = a.ack.player.id;
  expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: true });
  await waitFor<StateMsg>(a.socket, 'state', (m) => m.status === 'running');

  for (const barrier of [0, 1]) {
    const q = await waitFor<QuestionMsg>(a.socket, 'question', (m) => m.barrierIndex === barrier);
    if (barrier > 0) await sleep(RATE_LIMIT_MS + 30);
    expect(await emitAck(a.socket, 'answer', { questionId: q.question.id, answer: correctAnswer(byId.get(q.question.id)!) })).toEqual({ ok: true });
  }
  const before = await waitFor<QuestionMsg>(a.socket, 'question', (m) => m.barrierIndex === 2);

  const from = screen.received.length;
  a.socket.close();
  await waitFor<PlayerProgress>(screen, 'progress', (m) => m.id === id && !m.connected, from);

  const again = await connectPlayer(ctx.url);
  const ack = await emitAck<ResumeAck>(again, 'resume', { playerToken: a.ack.playerToken });
  if (!ack.ok) throw new Error(ack.error);
  expect(ack.player).toMatchObject({ id, barrier: 2, penalties: 0, points: 200, connected: true, finishMs: null });
  expect(ack.session).toMatchObject({ id: sessionId, status: 'running' });
  const q = await waitFor<QuestionMsg>(again, 'question');
  expect(q.question.id).toBe(before.question.id);
  expect(q.barrierIndex).toBe(2);
  expect(q.remainingMs).toBeLessThanOrEqual(before.remainingMs);
  await waitFor<PlayerProgress>(screen, 'progress', (m) => m.id === id && m.connected, from);
}, 10_000);

it('resume refuses a bad token, a kicked player and an ended session', async () => {
  const quiz = seedQuiz(ctx.app, 5, 1);
  const { sessionId, pin } = await hostSession(ctx, quiz.id);
  const teacher = await connectTeacher(ctx.url, sessionId, ctx.cookie);
  const p = await connectPlayer(ctx.url);
  expect(await emitAck(p, 'resume', { playerToken: 'nope' })).toEqual({ ok: false, error: 'bad_token' });
  expect(await emitAck(p, 'resume', { playerToken: 42 })).toEqual({ ok: false, error: 'bad_token' });
  const a = await joinAs(ctx.url, pin, 'An');
  const b = await joinAs(ctx.url, pin, 'Bình');
  expect(await emitAck(teacher, 'host:kick', { playerId: b.ack.player.id })).toEqual({ ok: true });
  expect(await emitAck(p, 'resume', { playerToken: b.ack.playerToken })).toEqual({ ok: false, error: 'kicked' });
  expect(await emitAck(teacher, 'host:end', {})).toEqual({ ok: true });
  expect(await emitAck(p, 'resume', { playerToken: a.ack.playerToken })).toEqual({ ok: false, error: 'ended' });
});
