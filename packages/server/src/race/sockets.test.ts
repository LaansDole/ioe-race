import { afterEach, beforeEach, expect, it } from 'vitest';
import type {
  CountdownMsg,
  JoinAck,
  LobbyMsg,
  PlayerProgress,
  QuestionMsg,
  RaceEndMsg,
  SnapshotMsg,
  StateMsg,
} from '@ioe-race/shared';
import { createTestApp, seedQuiz, type TestApp } from '../testing/testApp';
import {
  autoPlay,
  closeAll,
  connectAs,
  connectPlayer,
  connectScreen,
  connectTeacher,
  emitAck,
  hostSession,
  joinAs,
  waitFor,
} from '../testing/sockets';

let ctx: TestApp;
beforeEach(async () => {
  ctx = await createTestApp();
});
afterEach(async () => {
  closeAll();
  await ctx.close();
});

async function lobby(barriers = 5, backups = 1) {
  const quiz = seedQuiz(ctx.app, barriers, backups);
  const { sessionId, pin } = await hostSession(ctx, quiz.id);
  const screen = await connectScreen(ctx.url, sessionId);
  const teacher = await connectTeacher(ctx.url, sessionId, ctx.cookie);
  return { quiz, sessionId, pin, screen, teacher };
}

it('a player joins by PIN; screen and teacher see the lobby; the ack carries token, player and session', async () => {
  const { sessionId, pin, screen, teacher } = await lobby();
  const snap = await waitFor<SnapshotMsg>(screen, 'snapshot');
  expect(snap.session).toMatchObject({ id: sessionId, pin, status: 'lobby', barrierCount: 5, raceElapsedMs: 0 });
  expect(snap.players).toEqual([]);
  const { ack } = await joinAs(ctx.url, pin, '  Minh   Anh ');
  expect(ack.playerToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
  expect(ack.player).toEqual({ id: expect.any(String), nickname: 'Minh Anh', carIndex: 0, connected: true });
  expect(ack.session).toMatchObject({ id: sessionId, pin, status: 'lobby' });
  expect(Object.keys(ack).sort()).toEqual(['ok', 'player', 'playerToken', 'session']);
  for (const watcher of [screen, teacher]) {
    const msg = await waitFor<LobbyMsg>(watcher, 'lobby', (m) => m.players.length === 1);
    expect(msg.players).toEqual([ack.player]);
  }
});

it('join errors: bad_pin, bad_nickname, nickname_taken, ended', async () => {
  const { pin, teacher } = await lobby();
  const p = await connectPlayer(ctx.url);
  const wrongPin = pin === '000000' ? '000001' : '000000';
  expect(await emitAck(p, 'join', { pin: wrongPin, nickname: 'An' })).toEqual({ ok: false, error: 'bad_pin' });
  expect(await emitAck(p, 'join', { pin: 123456, nickname: 'An' })).toEqual({ ok: false, error: 'bad_pin' });
  expect(await emitAck(p, 'join', { pin, nickname: '   ' })).toEqual({ ok: false, error: 'bad_nickname' });
  expect(await emitAck(p, 'join', { pin, nickname: 42 })).toEqual({ ok: false, error: 'bad_nickname' });
  await joinAs(ctx.url, pin, 'An');
  expect(await emitAck(p, 'join', { pin, nickname: 'an' })).toEqual({ ok: false, error: 'nickname_taken' });
  expect(await emitAck(teacher, 'host:end', {})).toEqual({ ok: true });
  expect(await emitAck(p, 'join', { pin, nickname: 'Bình' })).toEqual({ ok: false, error: 'ended' });
  expect(await emitAck(p, 'answer', { questionId: 'x', answer: { type: 'tf', value: true } })).toEqual({ ok: false, error: 'not_running' });
});

it('a bound socket cannot mint more players, but may rejoin after its session ends', async () => {
  const { pin, teacher } = await lobby();
  const p = await connectPlayer(ctx.url);
  const first = await emitAck<JoinAck>(p, 'join', { pin, nickname: 'An' });
  expect(first.ok).toBe(true);
  // One player per socket: repeating join must not fill the lobby with ghosts.
  for (const nickname of ['Bình', 'Cường', 'Dũng']) {
    expect(await emitAck(p, 'join', { pin, nickname })).toEqual({ ok: false, error: 'already_bound' });
  }
  expect(await emitAck(teacher, 'host:end', {})).toEqual({ ok: true });
  // After the race ends the same socket may join a fresh session.
  const second = await hostSession(ctx, seedQuiz(ctx.app, 5, 1).id);
  expect((await emitAck<JoinAck>(p, 'join', { pin: second.pin, nickname: 'An' })).ok).toBe(true);
});

it('a teacher socket needs a valid sid cookie; screen and teacher sockets need a known session', async () => {
  const { sessionId } = await lobby();
  await expect(connectTeacher(ctx.url, sessionId, 'sid=nope')).rejects.toThrow('unauthenticated');
  await expect(connectAs(ctx.url, { role: 'teacher', sessionId })).rejects.toThrow('unauthenticated');
  await expect(connectTeacher(ctx.url, 'missing', ctx.cookie)).rejects.toThrow('unknown_session');
  await expect(connectScreen(ctx.url, 'missing')).rejects.toThrow('unknown_session');
  const screen = await connectScreen(ctx.url, sessionId);
  // A screen has no host:* handlers, so the ack never comes (emitAck times out after 2 s).
  await expect(emitAck(screen, 'host:start', {})).rejects.toThrow();
});

it('host controls ack with the error codes of the contract', async () => {
  const { pin, teacher } = await lobby();
  expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: false, error: 'no_players' });
  expect(await emitAck(teacher, 'host:pause', {})).toEqual({ ok: false, error: 'not_running' });
  expect(await emitAck(teacher, 'host:resume', {})).toEqual({ ok: false, error: 'not_paused' });
  expect(await emitAck(teacher, 'host:kick', { playerId: 'nobody' })).toEqual({ ok: false, error: 'unknown_player' });
  expect(await emitAck(teacher, 'host:kick', {})).toEqual({ ok: false, error: 'unknown_player' });
  const { socket: player } = await joinAs(ctx.url, pin, 'An');
  expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: true });
  expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: false, error: 'not_in_lobby' });
  await waitFor<StateMsg>(teacher, 'state', (m) => m.status === 'running');
  expect(await emitAck(teacher, 'host:pause', {})).toEqual({ ok: true });
  await waitFor<StateMsg>(player, 'state', (m) => m.status === 'paused');
  const q = await waitFor<QuestionMsg>(player, 'question');
  expect(await emitAck(player, 'answer', { questionId: q.question.id, answer: { type: 'tf', value: true } })).toEqual({ ok: false, error: 'not_running' });
  expect(await emitAck(player, 'answer', { questionId: q.question.id })).toEqual({ ok: false, error: 'bad_payload' });
  expect(await emitAck(teacher, 'host:resume', {})).toEqual({ ok: true });
  expect(await emitAck(teacher, 'host:end', {})).toEqual({ ok: true });
  expect(await emitAck(teacher, 'host:end', {})).toEqual({ ok: false, error: 'already_ended' });
  await waitFor<StateMsg>(player, 'state', (m) => m.status === 'ended');
  await waitFor<RaceEndMsg>(player, 'raceEnd');
});

it('a full race over sockets: countdown, running state, questions, results, finished and raceEnd', async () => {
  const { quiz, pin, screen, teacher } = await lobby();
  const a = await joinAs(ctx.url, pin, 'An');
  const b = await joinAs(ctx.url, pin, 'Bình');
  const aDone = autoPlay(a.socket, quiz);
  const bDone = autoPlay(b.socket, quiz, { wrongFirst: true });
  expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: true });
  expect(await waitFor<CountdownMsg>(a.socket, 'countdown')).toEqual({ ms: 30 });
  expect(await waitFor<CountdownMsg>(screen, 'countdown')).toEqual({ ms: 30 });
  expect(await waitFor<StateMsg>(screen, 'state')).toEqual({ status: 'running', raceElapsedMs: 0 });
  expect(await waitFor<StateMsg>(a.socket, 'state')).toEqual({ status: 'running', raceElapsedMs: 0 });
  const first = await waitFor<QuestionMsg>(a.socket, 'question');
  expect(first).toMatchObject({ barrierIndex: 0, barrierCount: 5 });
  expect(first.remainingMs).toBeGreaterThan(29_000);
  expect(first.raceElapsedMs).toBeLessThan(1_000);
  const [fa, fb] = await Promise.all([aDone, bDone]);
  expect(fa).toMatchObject({ rank: 1, points: 500 });
  expect(fa.totalTimeMs).toBe(fa.finishMs);
  expect(fb).toMatchObject({ rank: 2, points: 450 });
  expect(fb.totalTimeMs).toBe(fb.finishMs + 5 * 5 * 1000);
  const end = await waitFor<RaceEndMsg>(screen, 'raceEnd');
  expect(end.results.map((r) => [r.rank, r.nickname])).toEqual([[1, 'An'], [2, 'Bình']]);
  expect(screen.received.filter((e) => e.event === 'progress')).toHaveLength(15);
  expect(await waitFor<StateMsg>(b.socket, 'state', (m) => m.status === 'ended')).toMatchObject({ status: 'ended' });
  expect((await waitFor<RaceEndMsg>(b.socket, 'raceEnd')).results).toHaveLength(2);
}, 20_000);

it('a late joiner while the race runs starts at barrier 0 with a question at once, and watchers get its progress', async () => {
  const { pin, screen, teacher } = await lobby();
  await joinAs(ctx.url, pin, 'An');
  expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: true });
  await waitFor<StateMsg>(screen, 'state', (m) => m.status === 'running');
  const late = await joinAs(ctx.url, pin, 'Muộn');
  expect(late.ack.session.status).toBe('running');
  const q = await waitFor<QuestionMsg>(late.socket, 'question');
  expect(q.barrierIndex).toBe(0);
  expect(q.remainingMs).toBeGreaterThan(29_000);
  const p = await waitFor<PlayerProgress>(screen, 'progress', (m) => m.id === late.ack.player.id);
  expect(p).toMatchObject({ nickname: 'Muộn', carIndex: 1, connected: true, barrier: 0, penalties: 0, points: 0, finishMs: null });
});

it('kick sends kicked, disconnects the player and removes it from the lobby', async () => {
  const { pin, screen, teacher } = await lobby();
  await joinAs(ctx.url, pin, 'An');
  const b = await joinAs(ctx.url, pin, 'Bình');
  await waitFor<LobbyMsg>(screen, 'lobby', (m) => m.players.length === 2);
  const gone = new Promise((resolve) => b.socket.once('disconnect', resolve));
  const from = screen.received.length;
  expect(await emitAck(teacher, 'host:kick', { playerId: b.ack.player.id })).toEqual({ ok: true });
  expect(await waitFor(b.socket, 'kicked')).toEqual({});
  await gone;
  const msg = await waitFor<LobbyMsg>(screen, 'lobby', () => true, from);
  expect(msg.players.map((p) => p.nickname)).toEqual(['An']);
});

it('connect changes are rebroadcast: lobby while in the lobby, progress during the race', async () => {
  const { pin, screen, teacher } = await lobby();
  const a = await joinAs(ctx.url, pin, 'An');
  let from = screen.received.length;
  a.socket.close();
  await waitFor<LobbyMsg>(screen, 'lobby', (m) => m.players[0]?.connected === false, from);
  const back = await connectPlayer(ctx.url);
  from = screen.received.length;
  expect((await emitAck(back, 'resume', { playerToken: a.ack.playerToken })).ok).toBe(true);
  await waitFor<LobbyMsg>(screen, 'lobby', (m) => m.players[0]?.connected === true, from);
  expect(await emitAck(teacher, 'host:start', {})).toEqual({ ok: true });
  await waitFor<StateMsg>(screen, 'state', (m) => m.status === 'running');
  from = screen.received.length;
  back.close();
  expect(await waitFor<PlayerProgress>(screen, 'progress', (m) => !m.connected, from)).toMatchObject({
    id: a.ack.player.id,
    connected: false,
    barrier: 0,
  });
});

it('A19: ten wrong PINs in a minute from one address get rate_limited and disconnected, until the window passes', async () => {
  let now = 1_700_000_000_000;
  const c = await createTestApp({ now: () => now });
  try {
    const quiz = seedQuiz(c.app);
    const { pin } = await hostSession(c, quiz.id);
    const wrong = pin === '000000' ? '000001' : '000000';
    const guesser = await connectPlayer(c.url);
    for (let i = 0; i < 10; i++) {
      now += 1_000;
      expect(await emitAck(guesser, 'join', { pin: wrong, nickname: 'An' })).toEqual({ ok: false, error: 'bad_pin' });
    }
    // The eleventh try is not even looked at, right PIN or not, on this socket or a new one from the same address.
    expect(await emitAck(guesser, 'join', { pin, nickname: 'An' })).toEqual({ ok: false, error: 'rate_limited' });
    await gone(guesser);
    const second = await connectPlayer(c.url);
    expect(await emitAck(second, 'join', { pin, nickname: 'An' })).toEqual({ ok: false, error: 'rate_limited' });
    await gone(second);
    expect(c.app.sessions.snapshot((await hostSessionId(c, pin))).players).toEqual([]);

    now += 51_000; // 60 s after the first wrong PIN, but not after the others
    const third = await connectPlayer(c.url);
    expect(await emitAck(third, 'join', { pin, nickname: 'An' })).toMatchObject({ ok: true });
    // Other join errors are not PIN guesses.
    for (let i = 0; i < 12; i++) {
      expect(await emitAck(third, 'join', { pin, nickname: 'An' })).toEqual({ ok: false, error: 'already_bound' });
    }
  } finally {
    await c.close();
  }
});

/** Resolves once the server has dropped the socket. */
const gone = (socket: { connected: boolean; once(event: 'disconnect', fn: () => void): unknown }) =>
  socket.connected ? new Promise<void>((resolve) => socket.once('disconnect', () => resolve())) : Promise.resolve();

/** The id of the unfinished session with this PIN. */
async function hostSessionId(c: TestApp, pin: string): Promise<string> {
  const row = c.app.deps.db.prepare('SELECT id FROM session WHERE pin = ?').pluck().get(pin);
  return row as string;
}

it('A21: a host socket loses its rights when the teacher session behind it is gone', async () => {
  const { sessionId, pin, teacher } = await lobby();
  await joinAs(ctx.url, pin, 'An');
  ctx.app.deps.auth.destroy(ctx.cookie.slice('sid='.length)); // expired or revoked, without the logout route
  for (const event of ['host:start', 'host:pause', 'host:resume', 'host:end', 'host:kick']) {
    if (!teacher.connected) break;
    expect(await emitAck(teacher, event, {}), event).toEqual({ ok: false, error: 'unauthenticated' });
  }
  await gone(teacher);
  expect(ctx.app.sessions.info(sessionId)!.status).toBe('lobby');
});

it('A21: logout disconnects the host sockets of that sid and leaves the teacher\'s other device alone', async () => {
  const { sessionId, pin, teacher } = await lobby();
  await joinAs(ctx.url, pin, 'An');
  const login = await ctx.app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { password: 'secret12' } });
  const tabletCookie = `sid=${login.cookies.find((c) => c.name === 'sid')!.value}`;
  const tablet = await connectTeacher(ctx.url, sessionId, tabletCookie);
  const res = await ctx.app.fastify.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: ctx.cookie } });
  expect(res.statusCode).toBe(200);
  await gone(teacher);
  expect(tablet.connected).toBe(true);
  expect(await emitAck(tablet, 'host:start', {})).toEqual({ ok: true });
});
