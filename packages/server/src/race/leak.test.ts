import { afterEach, expect, it } from 'vitest';
import { publicQuestionSchema, type JoinAck, type QuestionMsg, type RaceEndMsg, type StateMsg } from '@ioe-race/shared';
import { createTestApp, seedQuiz } from '../testing/testApp';
import {
  autoPlay,
  closeAll,
  connectPlayer,
  connectScreen,
  connectTeacher,
  emitAck,
  hostSession,
  joinAs,
  waitFor,
} from '../testing/sockets';

afterEach(() => closeAll());

it('no server-to-client payload contains an answer', async () => {
  const ctx = await createTestApp();
  try {
    // 6 barriers with 2 backups each: every question type appears as a primary and as a backup.
    const quiz = seedQuiz(ctx.app, 6, 2);
    const { sessionId, pin } = await hostSession(ctx, quiz.id);
    const screen = await connectScreen(ctx.url, sessionId);
    const teacher = await connectTeacher(ctx.url, sessionId, ctx.cookie);

    const kicked = await joinAs(ctx.url, pin, 'Bị loại');
    expect(await emitAck(teacher, 'host:kick', { playerId: kicked.ack.player.id })).toEqual({ ok: true });
    await waitFor(kicked.socket, 'kicked');

    const careful = await joinAs(ctx.url, pin, 'An');
    const sloppy = await joinAs(ctx.url, pin, 'Bình');
    const carefulDone = autoPlay(careful.socket, quiz);
    void autoPlay(sloppy.socket, quiz, { wrongFirst: true });
    expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: true });
    await waitFor<StateMsg>(screen, 'state', (m) => m.status === 'running');
    expect(await emitAck(teacher, 'host:pause', {})).toEqual({ ok: true });
    expect(await emitAck(teacher, 'host:resume', {})).toEqual({ ok: true });

    const late = await connectPlayer(ctx.url);
    const lateDone = autoPlay(late, quiz);
    expect((await emitAck<JoinAck>(late, 'join', { pin, nickname: 'Muộn' })).ok).toBe(true);

    await waitFor(sloppy.socket, 'result');
    sloppy.socket.close();
    const reloaded = await connectPlayer(ctx.url);
    const reloadedDone = autoPlay(reloaded, quiz, { wrongFirst: true });
    expect((await emitAck(reloaded, 'resume', { playerToken: sloppy.ack.playerToken })).ok).toBe(true);

    await Promise.all([carefulDone, lateDone, reloadedDone]);
    await waitFor<RaceEndMsg>(screen, 'raceEnd');
    await waitFor<RaceEndMsg>(teacher, 'raceEnd');
    await waitFor<RaceEndMsg>(careful.socket, 'raceEnd');

    const fillSecrets = quiz.questions.flatMap((q) => (q.answer.type === 'fill' ? q.answer.accepted : []));
    const solvedOrders = quiz.questions.flatMap((q) => (q.answer.type === 'order' ? q.answer.orders : []));
    const mcKeys = quiz.questions.flatMap((q) => (q.answer.type === 'mc' ? [q.answer.optionId] : []));
    const byId = new Map(quiz.questions.map((q) => [q.id, q]));
    expect(fillSecrets.length).toBeGreaterThan(0);
    expect(solvedOrders.length).toBeGreaterThan(0);
    expect(mcKeys.length).toBeGreaterThan(0);

    const players = [kicked.socket, careful.socket, sloppy.socket, reloaded, late];
    const watchers = [screen, teacher];
    let questions = 0;
    for (const socket of [...players, ...watchers]) {
      for (const { event, args } of socket.received) {
        const json = JSON.stringify(args);
        for (const secret of fillSecrets) expect(json, event).not.toContain(secret);
        // The solved word order, as consecutive JSON array items, anywhere in any payload.
        for (const order of solvedOrders) expect(json, event).not.toContain(JSON.stringify(order).slice(1, -1));
        expect(json, event).not.toMatch(/"(answer|accepted|orders|optionId)"\s*:/);
        if (event === 'question') {
          questions++;
          const msg = args[0] as QuestionMsg;
          expect(publicQuestionSchema.parse(msg.question)).toEqual(msg.question);
          const key = byId.get(msg.question.id)!.answer;
          if (key.type === 'order') {
            const chips = msg.question.chips.join('\u0000');
            expect(key.orders.some((o) => o.join('\u0000') === chips)).toBe(false);
          }
          // The correct option id may only appear inside the shuffled options list, next to the others.
          const outsideOptions = JSON.stringify({ ...msg, question: { ...msg.question, options: [] } });
          for (const id of mcKeys) expect(outsideOptions).not.toContain(id);
        } else {
          for (const id of mcKeys) expect(json, event).not.toContain(id);
        }
      }
    }
    // The projector shows the race only: no question content reaches a watcher.
    for (const socket of watchers) {
      expect(socket.received.some((e) => e.event === 'question')).toBe(false);
      expect(JSON.stringify(socket.received)).not.toContain('"prompt"');
    }
    expect(questions).toBeGreaterThan(20);
  } finally {
    await ctx.close();
  }
}, 30_000);
