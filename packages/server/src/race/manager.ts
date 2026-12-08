import { randomBytes } from 'node:crypto';
import {
  MAX_PLAYERS,
  addPlayer,
  answerInputSchema,
  computeResults,
  createRace,
  currentQuestion,
  endRace,
  newId,
  rank,
  removePlayer,
  startRace,
  submitAnswer,
  tick,
  toProgress,
  toPublicQuestion,
  validateNickname,
  validateQuizForHosting,
  type Ack,
  type EngineEvent,
  type FinishedMsg,
  type Issue,
  type JoinAck,
  type LobbyMsg,
  type PublicPlayer,
  type Question,
  type QuestionMsg,
  type RaceState,
  type ResultMsg,
  type ResultRow,
  type ResumeAck,
  type SessionInfo,
  type SessionStatus,
  type SnapshotMsg,
  type StateMsg,
} from '@ioe-race/shared';
import type { AppConfig } from '../config';
import type { QuizRepo } from '../db/quizRepo';
import { dbStatus, hashToken, type QuizSnapshot, type SessionRepo, type SessionRow } from '../db/sessionRepo';
import { RaceClock, type ClockSnapshot } from './clock';
import { joinUrls } from './joinUrls';
import { generatePin } from './pin';

export interface Outbox {
  emit(room: string, event: string, payload: unknown): void;
  disconnect(room: string): void;
}

export const rooms = {
  watch: (sessionId: string) => `session:${sessionId}:watch`,
  players: (sessionId: string) => `session:${sessionId}:players`,
  player: (playerId: string) => `player:${playerId}`,
};

/** What state_json holds. */
export interface SavedState {
  race: RaceState;
  clock: ClockSnapshot;
  status: SessionStatus;
}

export interface LiveSession {
  id: string;
  pin: string;
  snapshot: QuizSnapshot;
  race: RaceState;
  clock: RaceClock;
  status: SessionStatus;
  /** Open player sockets per player id; a player is connected while present. */
  sockets: Map<string, number>;
  countdown: NodeJS.Timeout | null;
  /** config.now() when the countdown ends; null outside a countdown. */
  countdownEndsAt: number | null;
}

export interface ManagerDeps {
  config: AppConfig;
  repo: SessionRepo;
  quizzes: QuizRepo;
  outbox: Outbox;
}

/** An unfinished session older than this is ended at boot instead of restored. */
export const STALE_SESSION_MS = 12 * 60 * 60 * 1000;

const fail = (error: string) => ({ ok: false as const, error });

export class SessionManager {
  private readonly live = new Map<string, LiveSession>();
  private readonly timer: NodeJS.Timeout;

  constructor(private readonly deps: ManagerDeps) {
    this.timer = setInterval(() => this.tickAll(), deps.config.tickMs);
    this.timer.unref();
  }

  close(): void {
    clearInterval(this.timer);
    for (const s of this.live.values()) if (s.countdown) clearTimeout(s.countdown);
  }

  create(
    quizId: string,
  ):
    | { ok: true; sessionId: string; pin: string }
    | { ok: false; error: 'not_found' }
    | { ok: false; error: 'quiz_invalid'; issues: Issue[] } {
    const quiz = this.deps.quizzes.get(quizId);
    if (!quiz) return { ok: false, error: 'not_found' };
    const { errors } = validateQuizForHosting(quiz);
    if (errors.length > 0) return { ok: false, error: 'quiz_invalid', issues: errors };
    const snapshot: QuizSnapshot = { title: quiz.title, settings: quiz.settings, questions: quiz.questions };
    const taken = new Set([...this.live.values()].filter((s) => s.status !== 'ended').map((s) => s.pin));
    const s: LiveSession = {
      id: newId(),
      pin: generatePin(taken, this.deps.config.randomPin),
      snapshot,
      race: createRace(snapshot),
      clock: new RaceClock(this.deps.config.now),
      status: 'lobby',
      sockets: new Map(),
      countdown: null,
      countdownEndsAt: null,
    };
    this.deps.repo.createSession({ id: s.id, quizId, pin: s.pin, snapshot, stateJson: this.stateJson(s) });
    this.live.set(s.id, s);
    return { ok: true, sessionId: s.id, pin: s.pin };
  }

  /** A live session, or one loaded from SQLite (every ended session). */
  get(id: string): LiveSession | undefined {
    const cached = this.live.get(id);
    if (cached) return cached;
    const row = this.deps.repo.getSession(id);
    if (!row) return undefined;
    const s = this.hydrate(row);
    // An ended session is read-only history: a fresh copy per read, never held in memory.
    if (s.status !== 'ended') this.live.set(id, s);
    return s;
  }

  /** At boot: bring back every session that had not ended (deviation 10), except stale ones, which are ended. */
  restore(): number {
    let restored = 0;
    for (const row of this.deps.repo.listUnfinished()) {
      if (this.live.has(row.id)) continue;
      this.deps.repo.resetConnected(row.id);
      const s = this.hydrate(row);
      if (this.deps.config.now() - row.createdAt > STALE_SESSION_MS) {
        // Nobody is coming back to yesterday's lobby; its PIN and memory are released.
        this.handle(s, endRace(s.race, 'teacher'));
        continue;
      }
      this.live.set(row.id, s);
      restored++;
    }
    return restored;
  }

  private hydrate(row: SessionRow): LiveSession {
    const saved = JSON.parse(row.stateJson) as SavedState;
    const status: SessionStatus = row.status === 'running' ? 'paused' : row.status;
    return {
      id: row.id,
      pin: row.pin,
      snapshot: row.quizSnapshot,
      race: saved.race,
      clock: new RaceClock(this.deps.config.now, saved.clock.elapsedMs),
      status,
      sockets: new Map(),
      countdown: null,
      countdownEndsAt: null,
    };
  }

  info(id: string): SessionInfo | null {
    const s = this.get(id);
    return s ? this.infoOf(s) : null;
  }

  snapshot(id: string): SnapshotMsg {
    const s = this.must(id);
    const { config } = this.deps;
    return {
      session: this.infoOf(s),
      players: s.race.order.map((pid) => toProgress(s.race, pid, s.sockets.has(pid))),
      // A projector opened or reconnected mid-countdown missed the `countdown` event.
      ...(s.status === 'countdown' && s.countdownEndsAt !== null
        ? { countdown: { ms: config.countdownMs, remainingMs: Math.max(0, s.countdownEndsAt - config.now()) } }
        : {}),
    };
  }

  /** Always rebuilt from the attempt table; kicked players are left out. */
  results(id: string): ResultRow[] | null {
    const row = this.deps.repo.getSession(id);
    if (!row) return null;
    const players = this.deps.repo.listPlayers(id).filter((p) => !p.kicked);
    return computeResults(
      players,
      this.deps.repo.listAttempts(id),
      createRace(row.quizSnapshot).barrierCount,
      row.quizSnapshot.settings.penaltyS,
    );
  }

  join(pin: string, nickname: string): Ack<JoinAck & { sessionId: string }> {
    const withPin = [...this.live.values()].filter((x) => x.pin === pin);
    const s = withPin.find((x) => x.status !== 'ended');
    if (!s) return fail(withPin.length > 0 || this.deps.repo.hasEndedPin(pin) ? 'ended' : 'bad_pin');
    const checked = validateNickname(
      nickname,
      s.race.order.map((id) => s.race.players[id].nickname),
    );
    if (!checked.ok) return checked;
    // A kick is a ban for this race: the same name does not walk back in.
    const wanted = checked.nickname.toLowerCase();
    if (this.deps.repo.listPlayers(s.id).some((p) => p.kicked && p.nickname.toLowerCase() === wanted)) {
      return fail('kicked');
    }
    if (s.race.order.length >= MAX_PLAYERS) return fail('session_full');
    const id = newId();
    const playerToken = randomBytes(24).toString('base64url');
    // A late join (running or paused) gets its first question from connect(), after the ack.
    const { player } = addPlayer(s.race, id, checked.nickname, s.clock.elapsed());
    this.deps.repo.transaction(() => {
      this.deps.repo.addPlayer({
        id,
        sessionId: s.id,
        nickname: player.nickname,
        carIndex: player.carIndex,
        tokenHash: hashToken(playerToken),
      });
      this.persist(s);
    });
    return {
      ok: true,
      sessionId: s.id,
      playerToken,
      player: { id, nickname: player.nickname, carIndex: player.carIndex, connected: true },
      session: this.infoOf(s),
    };
  }

  resume(playerToken: string): Ack<ResumeAck & { sessionId: string }> {
    const row = this.deps.repo.findPlayerByToken(playerToken);
    if (!row) return fail('bad_token');
    if (row.kicked) return fail('kicked');
    const s = this.get(row.sessionId);
    if (!s || s.status === 'ended') return fail('ended');
    return {
      ok: true,
      sessionId: s.id,
      player: toProgress(s.race, row.id, true),
      session: this.infoOf(s),
    };
  }

  /** A socket for this player is now in its rooms. */
  connect(sessionId: string, playerId: string): void {
    const s = this.live.get(sessionId);
    const player = s?.race.players[playerId];
    if (!s || !player) return;
    const count = (s.sockets.get(playerId) ?? 0) + 1;
    s.sockets.set(playerId, count);
    if (count === 1) {
      this.deps.repo.setConnected(playerId, true);
      this.broadcastPlayer(s, playerId);
    }
    const room = rooms.player(playerId);
    if (player.finishMs !== null) {
      this.deps.outbox.emit(room, 'finished', this.finishedMsg(s, playerId));
      return;
    }
    const cur = currentQuestion(s.race, playerId);
    if (cur && (s.status === 'running' || s.status === 'paused')) {
      this.deps.outbox.emit(room, 'question', this.questionMsg(s, playerId, cur.question, cur.deadlineMs));
    }
  }

  disconnect(sessionId: string, playerId: string): void {
    const s = this.live.get(sessionId);
    if (!s) {
      // Ended and evicted: there is nobody to tell, but the row should not say "connected" for ever.
      this.deps.repo.setConnected(playerId, false);
      return;
    }
    if (!s.race.players[playerId]) return;
    const count = (s.sockets.get(playerId) ?? 1) - 1;
    if (count > 0) {
      s.sockets.set(playerId, count);
      return;
    }
    s.sockets.delete(playerId);
    this.deps.repo.setConnected(playerId, false);
    if (s.status !== 'ended') this.broadcastPlayer(s, playerId);
  }

  answer(sessionId: string, playerId: string, payload: unknown): Ack {
    const s = this.live.get(sessionId);
    if (!s) return fail('not_running');
    const p = payload as { questionId?: unknown; answer?: unknown } | null | undefined;
    const parsed = answerInputSchema.safeParse(p?.answer);
    if (typeof p?.questionId !== 'string' || p.questionId.length > 64 || !parsed.success) {
      return fail('bad_payload');
    }
    if (s.status !== 'running') return fail('not_running');
    const r = submitAnswer(s.race, playerId, p.questionId, parsed.data, s.clock.elapsed(), this.deps.config.rng);
    // 'expired' carries the timeout the engine applied instead of grading.
    if (r.events) this.handle(s, r.events);
    if (!r.ok) return fail(r.error);
    return { ok: true };
  }

  hostPause(id: string): Ack {
    const s = this.must(id);
    if (s.status !== 'running') return fail('not_running');
    s.clock.pause();
    s.status = 'paused';
    this.persist(s);
    this.toAll(s, 'state', this.stateMsg(s));
    return { ok: true };
  }

  hostResume(id: string): Ack {
    const s = this.must(id);
    if (s.status !== 'paused') return fail('not_paused');
    s.clock.start();
    s.status = 'running';
    this.persist(s);
    this.toAll(s, 'state', this.stateMsg(s));
    return { ok: true };
  }

  hostStart(id: string): Ack {
    const s = this.must(id);
    if (s.status !== 'lobby') return fail('not_in_lobby');
    if (s.race.order.length === 0) return fail('no_players');
    s.status = 'countdown';
    this.persist(s);
    this.toAll(s, 'countdown', { ms: this.deps.config.countdownMs });
    s.countdownEndsAt = this.deps.config.now() + this.deps.config.countdownMs;
    s.countdown = setTimeout(() => this.beginRace(s), this.deps.config.countdownMs);
    return { ok: true };
  }

  hostEnd(id: string): Ack {
    const s = this.must(id);
    if (s.status === 'ended') return fail('already_ended');
    this.handle(s, endRace(s.race, 'teacher'));
    return { ok: true };
  }

  hostKick(id: string, playerId: string): Ack {
    const s = this.must(id);
    if (!s.race.players[playerId]) return fail('unknown_player');
    const events = removePlayer(s.race, playerId);
    s.sockets.delete(playerId);
    this.deps.repo.transaction(() => {
      this.deps.repo.setKicked(playerId);
      this.persist(s);
    });
    this.deps.outbox.emit(rooms.player(playerId), 'kicked', {});
    this.deps.outbox.disconnect(rooms.player(playerId));
    // In every status: `lobby` is the authoritative player list for screens.
    this.emitLobby(s);
    if (events.length > 0) this.handle(s, events);
    return { ok: true };
  }

  /** Question timeouts and the race limit, for every running session. */
  tickAll(): void {
    for (const s of this.live.values()) {
      if (s.status !== 'running') continue;
      const events = tick(s.race, s.clock.elapsed(), this.deps.config.rng);
      if (events.length > 0) this.handle(s, events);
    }
  }

  private must(id: string): LiveSession {
    const s = this.get(id);
    if (!s) throw new Error(`unknown session ${id}`);
    return s;
  }

  private beginRace(s: LiveSession): void {
    s.countdown = null;
    s.countdownEndsAt = null;
    if (s.status !== 'countdown') return;
    s.clock.start();
    const events = startRace(s.race, 0);
    s.status = 'running';
    this.persist(s, { startedAt: this.deps.config.now() });
    this.toAll(s, 'state', { status: 'running', raceElapsedMs: 0 } satisfies StateMsg);
    this.handle(s, events);
  }

  private handle(s: LiveSession, events: EngineEvent[]): void {
    const { repo, outbox } = this.deps;
    if (events.some((e) => e.kind === 'raceEnd')) {
      s.status = 'ended';
      s.clock.pause();
      if (s.countdown) clearTimeout(s.countdown);
      s.countdown = null;
    }
    repo.transaction(() => {
      for (const e of events) {
        if (e.kind !== 'result') continue;
        repo.addAttempt(s.id, {
          playerId: e.playerId,
          questionId: e.questionId,
          barrierIndex: e.barrierIndex,
          answer: e.answer,
          correct: e.correct,
          timedOut: e.timedOut,
          msTaken: e.msTaken,
          atMs: e.atMs,
        });
      }
      this.persist(s, s.status === 'ended' ? { endedAt: this.deps.config.now() } : {});
    });
    for (const e of events) {
      switch (e.kind) {
        case 'question':
          outbox.emit(rooms.player(e.playerId), 'question', this.questionMsg(s, e.playerId, e.question, e.deadlineMs));
          break;
        case 'result': {
          const msg: ResultMsg = {
            correct: e.correct,
            timedOut: e.timedOut,
            barrier: e.barrier,
            gained: e.gained,
            points: e.points,
            penalties: e.penalties,
            penaltyS: e.penaltyS,
          };
          outbox.emit(rooms.player(e.playerId), 'result', msg);
          if (s.race.players[e.playerId]) {
            outbox.emit(rooms.watch(s.id), 'progress', toProgress(s.race, e.playerId, s.sockets.has(e.playerId)));
          }
          break;
        }
        case 'finished':
          outbox.emit(rooms.player(e.playerId), 'finished', this.finishedMsg(s, e.playerId));
          break;
        case 'raceEnd':
          this.announceEnd(s);
          break;
      }
    }
    // After the announcement: an ended session is history in SQLite, not a live object.
    if (s.status === 'ended') this.live.delete(s.id);
  }

  private announceEnd(s: LiveSession): void {
    const results = this.results(s.id) ?? [];
    this.toAll(s, 'state', this.stateMsg(s));
    this.deps.outbox.emit(rooms.watch(s.id), 'raceEnd', { results });
    for (const id of s.race.order) {
      this.deps.outbox.emit(rooms.player(id), 'raceEnd', {
        results: results.filter((r) => r.rank <= 3 || r.playerId === id),
      });
    }
  }

  /** The only place a question is turned into a wire payload. */
  private questionMsg(s: LiveSession, playerId: string, q: Question, deadlineMs: number): QuestionMsg {
    const now = s.clock.elapsed();
    return {
      question: toPublicQuestion(q, this.deps.config.rng),
      remainingMs: Math.max(0, deadlineMs - now),
      barrierIndex: s.race.players[playerId].barrier,
      barrierCount: s.race.barrierCount,
      raceElapsedMs: now,
    };
  }

  private finishedMsg(s: LiveSession, playerId: string): FinishedMsg {
    const row = rank(s.race).find((r) => r.playerId === playerId)!;
    return { rank: row.rank, finishMs: row.finishMs!, totalTimeMs: row.totalTimeMs!, points: row.points };
  }

  private broadcastPlayer(s: LiveSession, playerId: string): void {
    if (s.status === 'lobby' || s.status === 'countdown') this.emitLobby(s);
    else this.deps.outbox.emit(rooms.watch(s.id), 'progress', toProgress(s.race, playerId, s.sockets.has(playerId)));
  }

  private emitLobby(s: LiveSession): void {
    const players: PublicPlayer[] = s.race.order.map((id) => {
      const p = s.race.players[id];
      return { id, nickname: p.nickname, carIndex: p.carIndex, connected: s.sockets.has(id) };
    });
    this.deps.outbox.emit(rooms.watch(s.id), 'lobby', { players } satisfies LobbyMsg);
  }

  private toAll(s: LiveSession, event: string, payload: unknown): void {
    this.deps.outbox.emit(rooms.watch(s.id), event, payload);
    this.deps.outbox.emit(rooms.players(s.id), event, payload);
  }

  private stateMsg(s: LiveSession): StateMsg {
    return { status: s.status, raceElapsedMs: s.clock.elapsed() };
  }

  private infoOf(s: LiveSession): SessionInfo {
    return {
      id: s.id,
      pin: s.pin,
      status: s.status,
      quizTitle: s.snapshot.title,
      barrierCount: s.race.barrierCount,
      raceLimitS: s.snapshot.settings.raceLimitS,
      penaltyS: s.snapshot.settings.penaltyS,
      raceElapsedMs: s.clock.elapsed(),
      joinUrls: joinUrls(this.deps.config.port, s.pin),
    };
  }

  // ponytail: the whole engine state is rewritten on every change; split per-player rows if 50 players ever make this slow.
  private persist(s: LiveSession, times: { startedAt?: number; endedAt?: number } = {}): void {
    this.deps.repo.updateSession(s.id, { status: dbStatus(s.status), stateJson: this.stateJson(s), ...times });
  }

  private stateJson(s: LiveSession): string {
    return JSON.stringify({ race: s.race, clock: s.clock.toJSON(), status: s.status } satisfies SavedState);
  }
}
