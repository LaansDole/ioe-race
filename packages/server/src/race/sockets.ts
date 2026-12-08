import type { Server, Socket } from 'socket.io';
import type { Ack, JoinAck, ResumeAck } from '@ioe-race/shared';
import { sidFromCookieHeader } from '../auth/guard';
import type { AuthSessions } from '../auth/sessions';
import { rooms, type SessionManager } from './manager';

export interface SocketDeps {
  sessions: SessionManager;
  auth: AuthSessions;
}

type Reply = (ack: Ack) => void;

/** Registers an acknowledged event. Events sent without an ack callback are ignored. */
function on(socket: Socket, event: string, handler: (payload: unknown, reply: Reply) => void): void {
  socket.on(event, (...args: unknown[]) => {
    const reply = args.at(-1);
    if (typeof reply === 'function') handler(args.length > 1 ? args[0] : undefined, reply as Reply);
  });
}

/** A string field of an untrusted payload, or '' (which every caller rejects with its own error code). */
function str(payload: unknown, key: string): string {
  const value = (payload as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === 'string' ? value : '';
}

export function attachSockets(io: Server, deps: SocketDeps): void {
  const { sessions } = deps;

  io.use((socket, next) => {
    const auth = (socket.handshake.auth ?? {}) as { role?: unknown; sessionId?: unknown };
    if (auth.role === 'player') {
      socket.data.role = 'player';
      return next();
    }
    if (auth.role === 'teacher') {
      const sid = sidFromCookieHeader(socket.handshake.headers.cookie);
      if (!sid || !deps.auth.get(sid)) return next(new Error('unauthenticated'));
    }
    const known = typeof auth.sessionId === 'string' && sessions.get(auth.sessionId) !== undefined;
    if ((auth.role !== 'screen' && auth.role !== 'teacher') || !known) return next(new Error('unknown_session'));
    socket.data.role = auth.role;
    socket.data.sessionId = auth.sessionId;
    next();
  });

  io.on('connection', (socket) => {
    if (socket.data.role === 'player') {
      playerHandlers(socket);
      return;
    }
    const sessionId = socket.data.sessionId as string;
    void socket.join(rooms.watch(sessionId));
    socket.emit('snapshot', sessions.snapshot(sessionId));
    if (sessions.get(sessionId)!.status === 'ended') socket.emit('raceEnd', { results: sessions.results(sessionId) });
    if (socket.data.role === 'teacher') hostHandlers(socket, sessionId);
  });

  function playerHandlers(socket: Socket): void {
    let bound: { sessionId: string; playerId: string } | null = null;

    const bind = (sessionId: string, playerId: string) => {
      if (bound) {
        void socket.leave(rooms.player(bound.playerId));
        void socket.leave(rooms.players(bound.sessionId));
        sessions.disconnect(bound.sessionId, bound.playerId);
      }
      bound = { sessionId, playerId };
      void socket.join(rooms.player(playerId));
      void socket.join(rooms.players(sessionId));
    };

    on(socket, 'join', (payload, reply) => {
      // One player per socket: without this guard, a single client replaying
      // join fills the lobby (and the player table) with ghost cars.
      // Re-joining is allowed once the old session ended or the player was kicked.
      if (bound) {
        const old = sessions.get(bound.sessionId);
        const gone = !old || old.status === 'ended' || !old.race.players[bound.playerId];
        if (!gone) return reply({ ok: false, error: 'already_bound' });
      }
      const r = sessions.join(str(payload, 'pin'), str(payload, 'nickname'));
      if (!r.ok) return reply(r);
      bind(r.sessionId, r.player.id);
      const ack: Ack<JoinAck> = { ok: true, playerToken: r.playerToken, player: r.player, session: r.session };
      reply(ack);
      sessions.connect(r.sessionId, r.player.id);
    });
    on(socket, 'resume', (payload, reply) => {
      const r = sessions.resume(str(payload, 'playerToken'));
      if (!r.ok) return reply(r);
      bind(r.sessionId, r.player.id);
      const ack: Ack<ResumeAck> = { ok: true, player: r.player, session: r.session };
      reply(ack);
      sessions.connect(r.sessionId, r.player.id);
    });

    on(socket, 'answer', (payload, reply) => {
      reply(bound ? sessions.answer(bound.sessionId, bound.playerId, payload) : { ok: false, error: 'not_running' });
    });

    socket.on('disconnect', () => {
      if (bound) sessions.disconnect(bound.sessionId, bound.playerId);
    });
  }

  function hostHandlers(socket: Socket, sessionId: string): void {
    on(socket, 'host:start', (_p, reply) => reply(sessions.hostStart(sessionId)));
    on(socket, 'host:pause', (_p, reply) => reply(sessions.hostPause(sessionId)));
    on(socket, 'host:resume', (_p, reply) => reply(sessions.hostResume(sessionId)));
    on(socket, 'host:end', (_p, reply) => reply(sessions.hostEnd(sessionId)));
    on(socket, 'host:kick', (payload, reply) => reply(sessions.hostKick(sessionId, str(payload, 'playerId'))));
  }
}
