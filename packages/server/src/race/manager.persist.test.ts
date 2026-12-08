import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { currentQuestion } from '@ioe-race/shared';
import { openDb } from '../db/open';
import { createHarness } from '../testing/managerHarness';
import { rooms, type SavedState } from './manager';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function dbFile(): string {
  const dir = mkdtempSync(join(tmpdir(), 'vedich-'));
  dirs.push(dir);
  return join(dir, 'race.db');
}

it('pause freezes the race clock and question timers; resume continues from the same time', async () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const a = h.join(pin, 'An').playerId;
  h.manager.hostStart(sessionId);
  await h.flush();
  expect(h.manager.hostResume(sessionId)).toEqual({ ok: false, error: 'not_paused' });
  h.advance(1_000);
  expect(h.manager.hostPause(sessionId)).toEqual({ ok: true });
  expect(h.manager.hostPause(sessionId)).toEqual({ ok: false, error: 'not_running' });
  for (const room of [rooms.watch(sessionId), rooms.players(sessionId)]) {
    expect(h.to(room, 'state').at(-1)).toEqual({ status: 'paused', raceElapsedMs: 1_000 });
  }
  h.advance(60_000);
  h.manager.tickAll();
  expect(h.to(rooms.player(a), 'result')).toEqual([]);
  expect(h.manager.info(sessionId)!.raceElapsedMs).toBe(1_000);
  expect(h.manager.hostResume(sessionId)).toEqual({ ok: true });
  expect(h.to(rooms.watch(sessionId), 'state').at(-1)).toEqual({ status: 'running', raceElapsedMs: 1_000 });
  h.advance(28_999);
  h.manager.tickAll();
  expect(h.to(rooms.player(a), 'result')).toEqual([]);
  h.advance(1);
  h.manager.tickAll();
  expect(h.to(rooms.player(a), 'result')).toEqual([
    { correct: false, timedOut: true, barrier: 0, gained: 0, points: 0, penalties: 1, penaltyS: 5 },
  ]);
  expect(h.to(rooms.player(a), 'question').at(-1)).toMatchObject({ barrierIndex: 0, remainingMs: 30_000, raceElapsedMs: 30_000 });
});

it("a disconnected player's question still times out, and the next one is waiting when it comes back", async () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const a = h.join(pin, 'An');
  h.manager.hostStart(sessionId);
  await h.flush();
  const firstId = currentQuestion(h.manager.get(sessionId)!.race, a.playerId)!.question.id;
  h.manager.disconnect(sessionId, a.playerId);
  expect(h.to(rooms.watch(sessionId), 'progress').at(-1)).toMatchObject({ id: a.playerId, connected: false });
  h.advance(30_000);
  h.manager.tickAll();
  expect(h.repo.listAttempts(sessionId)).toEqual([
    expect.objectContaining({ playerId: a.playerId, questionId: firstId, correct: false, timedOut: true, answer: null, atMs: 30_000 }),
  ]);
  h.advance(10_000);
  const back = h.manager.resume(a.token);
  expect(back.ok && back.player).toMatchObject({ barrier: 0, penalties: 1, connected: true });
  const before = h.to(rooms.player(a.playerId), 'question').length;
  h.manager.connect(sessionId, a.playerId);
  const sent = h.to(rooms.player(a.playerId), 'question');
  expect(sent).toHaveLength(before + 1);
  expect(sent.at(-1).question.id).not.toBe(firstId);
  expect(sent.at(-1)).toMatchObject({ barrierIndex: 0, remainingMs: 20_000, raceElapsedMs: 40_000 });
});

it('every join, answer, pause and end is written to SQLite with the stored status mapping', async () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const saved = () => JSON.parse(h.repo.getSession(sessionId)!.stateJson) as SavedState;
  expect(h.repo.getSession(sessionId)!.status).toBe('lobby');
  const a = h.join(pin, 'An').playerId;
  expect(saved().race.order).toEqual([a]);
  h.manager.hostStart(sessionId);
  expect(h.repo.getSession(sessionId)!.status).toBe('lobby');
  expect(saved().status).toBe('countdown');
  await h.flush();
  expect(h.repo.getSession(sessionId)).toMatchObject({ status: 'running', startedAt: h.clock.t });
  h.advance(1_000);
  h.answerCurrent(sessionId, a, true);
  expect(h.repo.listAttempts(sessionId)).toHaveLength(1);
  expect(saved().race.players[a].barrier).toBe(1);
  h.manager.hostPause(sessionId);
  expect(h.repo.getSession(sessionId)!.status).toBe('running');
  expect(saved()).toMatchObject({ status: 'paused', clock: { elapsedMs: 1_000, running: false } });
  h.advance(5_000);
  expect(h.manager.hostEnd(sessionId)).toEqual({ ok: true });
  expect(h.manager.hostEnd(sessionId)).toEqual({ ok: false, error: 'already_ended' });
  expect(h.repo.getSession(sessionId)).toMatchObject({ status: 'ended', endedAt: h.clock.t });
  expect(saved().race.status).toBe('ended');
});

it('restore brings a running race back paused, with positions and race time intact; downtime does not count', async () => {
  const file = dbFile();
  const clock = { t: 1_000_000 };
  const db1 = openDb(file);
  const h1 = createHarness({ db: db1, clock });
  const { sessionId, pin } = h1.host(h1.seed());
  const a = h1.join(pin, 'An');
  h1.join(pin, 'Bình');
  h1.manager.hostStart(sessionId);
  await h1.flush();
  h1.advance(2_000);
  h1.answerCurrent(sessionId, a.playerId, true);
  h1.advance(1_000); // not saved: race time after the last saved change does not count after a crash
  h1.manager.close();
  db1.close();

  clock.t += 3_600_000;
  const db2 = openDb(file);
  const h2 = createHarness({ db: db2, clock });
  expect(h2.manager.restore()).toBe(1);
  expect(h2.manager.get(sessionId)!.status).toBe('paused');
  expect(h2.manager.info(sessionId)).toMatchObject({ status: 'paused', raceElapsedMs: 2_000 });
  expect(h2.repo.listPlayers(sessionId).every((p) => !p.connected)).toBe(true);
  const back = h2.manager.resume(a.token);
  expect(back.ok && back.player).toMatchObject({ id: a.playerId, barrier: 1, points: 100, connected: true });
  h2.manager.connect(sessionId, a.playerId);
  expect(h2.to(rooms.player(a.playerId), 'question').at(-1)).toMatchObject({ barrierIndex: 1, remainingMs: 30_000, raceElapsedMs: 2_000 });
  expect(h2.manager.answer(sessionId, a.playerId, { questionId: 'x', answer: { type: 'tf', value: true } })).toEqual({ ok: false, error: 'not_running' });
  expect(h2.manager.hostResume(sessionId)).toEqual({ ok: true });
  h2.advance(500);
  expect(h2.manager.info(sessionId)!.raceElapsedMs).toBe(2_500);
  h2.manager.close();
  db2.close();
});

it('restore brings a lobby session back as lobby and its PIN still accepts players; ended sessions load on demand', async () => {
  const file = dbFile();
  const clock = { t: 1_000_000 };
  const db1 = openDb(file);
  const h1 = createHarness({ db: db1, clock });
  const lobby = h1.host(h1.seed());
  h1.join(lobby.pin, 'An');
  const done = h1.host(h1.seed());
  h1.join(done.pin, 'Chi');
  h1.manager.hostEnd(done.sessionId);
  h1.manager.close();
  db1.close();

  const db2 = openDb(file);
  const h2 = createHarness({ db: db2, clock });
  expect(h2.manager.restore()).toBe(1);
  expect(h2.manager.get(lobby.sessionId)!.status).toBe('lobby');
  const b = h2.manager.join(lobby.pin, 'Bình');
  expect(b.ok && b.player.carIndex).toBe(1);
  expect(h2.manager.info(done.sessionId)).toMatchObject({ status: 'ended', pin: done.pin });
  expect(h2.manager.results(done.sessionId)!.map((r) => r.nickname)).toEqual(['Chi']);
  h2.manager.close();
  db2.close();
});

it('A20: an ended session leaves memory; it is served from SQLite afterwards and its PIN still answers ended', async () => {
  const h = createHarness();
  const { sessionId, pin } = h.host(h.seed());
  const a = h.join(pin, 'An').playerId;
  h.manager.hostStart(sessionId);
  await h.flush();
  const live = h.manager.get(sessionId)!;
  expect(h.manager.get(sessionId)).toBe(live);
  expect(h.manager.hostEnd(sessionId)).toEqual({ ok: true });
  // Not cached any more: every read is a fresh copy built from the stored row.
  const first = h.manager.get(sessionId)!;
  expect(first).not.toBe(live);
  expect(h.manager.get(sessionId)).not.toBe(first);
  expect(first.status).toBe('ended');
  expect(h.manager.info(sessionId)).toMatchObject({ status: 'ended', pin });
  expect(h.manager.snapshot(sessionId).players.map((p) => p.id)).toEqual([a]);
  expect(h.manager.results(sessionId)).toHaveLength(1);
  expect(h.manager.hostEnd(sessionId)).toEqual({ ok: false, error: 'already_ended' });
  expect(h.manager.join(pin, 'Lan')).toEqual({ ok: false, error: 'ended' });
  // Sockets that close after the end are still recorded.
  h.manager.disconnect(sessionId, a);
  expect(h.repo.listPlayers(sessionId)[0].connected).toBe(false);
});

it('A20: restore ends lobbies and paused races that are more than 12 hours old', async () => {
  const path = dbFile();
  const clock = { t: 1_700_000_000_000 };
  const before = createHarness({ db: openDb(path), clock });
  const oldLobby = before.host(before.seed());
  const oldRace = before.host(before.seed());
  before.join(oldRace.pin, 'An');
  before.manager.hostStart(oldRace.sessionId);
  await before.flush();
  clock.t += 12 * 3_600_000 - 60_000;
  const fresh = before.host(before.seed());
  before.manager.close();
  before.db.close();

  clock.t += 60_001; // the first two are now just over 12 hours old
  const after = createHarness({ db: openDb(path), clock });
  expect(after.manager.restore()).toBe(1);
  expect(after.manager.info(fresh.sessionId)!.status).toBe('lobby');
  for (const old of [oldLobby, oldRace]) {
    expect(after.manager.info(old.sessionId)!.status).toBe('ended');
    expect(after.repo.getSession(old.sessionId)).toMatchObject({ status: 'ended', endedAt: clock.t });
    expect(after.manager.join(old.pin, 'Lan')).toEqual({ ok: false, error: 'ended' });
  }
  expect(after.manager.results(oldRace.sessionId)).toHaveLength(1);
  after.manager.close();
  after.db.close();
});
