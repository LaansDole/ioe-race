import { afterEach, expect, it } from 'vitest';
import type { LobbyMsg, PlayerProgress } from '@ioe-race/shared';
import { runBots } from '../../scripts/bots';
import { createTestApp, seedQuiz } from '../testing/testApp';
import { closeAll, connectScreen, connectTeacher, emitAck, hostSession, waitFor } from '../testing/sockets';

afterEach(() => closeAll());

it('40 bots: p95 progress latency under 300 ms', async () => {
  const ctx = await createTestApp();
  try {
    const quiz = seedQuiz(ctx.app, 5, 2);
    const { sessionId, pin } = await hostSession(ctx, quiz.id);
    const screen = await connectScreen(ctx.url, sessionId);
    const teacher = await connectTeacher(ctx.url, sessionId, ctx.cookie);

    // Latency = a bot emitting `answer` until the screen receives that player's `progress`.
    const sentAt = new Map<string, number[]>();
    const latencies: number[] = [];
    screen.on('progress', (p: PlayerProgress) => {
      const t = sentAt.get(p.id)?.shift();
      if (t !== undefined) latencies.push(performance.now() - t);
    });

    const run = runBots({
      url: ctx.url,
      pin,
      count: 40,
      accuracy: 0.8,
      minDelayMs: 0,
      maxDelayMs: 300,
      key: quiz,
      seed: 42,
      onAnswerSent: (playerId) => {
        const list = sentAt.get(playerId) ?? [];
        list.push(performance.now());
        sentAt.set(playerId, list);
      },
    });
    await waitFor<LobbyMsg>(screen, 'lobby', (m) => m.players.length === 40 && m.players.every((p) => p.connected));
    expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: true });
    const report = await run;

    expect(report).toMatchObject({ joined: 40, finished: 40, errors: [] });
    expect(report.answers).toBeGreaterThanOrEqual(200);
    expect(latencies).toHaveLength(report.answers);
    latencies.sort((a, b) => a - b);
    const p95 = latencies[Math.ceil(latencies.length * 0.95) - 1];
    expect(p95).toBeLessThan(300);
  } finally {
    await ctx.close();
  }
}, 60_000);
