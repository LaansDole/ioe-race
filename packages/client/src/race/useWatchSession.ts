import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { EVENTS } from '@ioe-race/shared';
import type { Ack, CountdownMsg, LobbyMsg, PlayerProgress, RaceEndMsg, SnapshotMsg, StateMsg } from '@ioe-race/shared';
import { connectSocket, emitAck, type Socket } from './socket';
import { clockNow } from './useClock';
import { initialWatchState, watchReducer, type WatchState } from './watchStore';

/** connect_error messages that will not fix themselves by reconnecting. */
export const FATAL_CONNECT_ERRORS: readonly string[] = ['unknown_session', 'unauthenticated'];

export interface WatchSession {
  state: WatchState;
  error: string | null;
  /** The socket dropped after connecting; false again once it is back. */
  offline: boolean;
  emit<T = object>(event: string, payload?: unknown): Promise<Ack<T>>;
}

/** Screen or teacher socket for one session. The server sends `snapshot` on every (re)connect. */
export function useWatchSession(role: 'screen' | 'teacher', sessionId: string): WatchSession {
  const [state, dispatch] = useReducer(watchReducer, initialWatchState);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = connectSocket({ role, sessionId });
    socketRef.current = socket;
    socket.on('connect', () => {
      setError(null);
      setOffline(false);
    });
    socket.on('disconnect', () => {
      setOffline(true);
      dispatch({ type: 'offline', at: clockNow() });
    });
    socket.on('connect_error', (err: Error) => {
      if (FATAL_CONNECT_ERRORS.includes(err.message)) setError(err.message);
    });
    socket.on(EVENTS.snapshot, (msg: SnapshotMsg) => dispatch({ type: 'snapshot', msg, at: clockNow() }));
    socket.on(EVENTS.lobby, (msg: LobbyMsg) => dispatch({ type: 'lobby', msg }));
    socket.on(EVENTS.progress, (msg: PlayerProgress) => dispatch({ type: 'progress', msg }));
    socket.on(EVENTS.countdown, (msg: CountdownMsg) => dispatch({ type: 'countdown', msg, at: clockNow() }));
    socket.on(EVENTS.state, (msg: StateMsg) => dispatch({ type: 'state', msg, at: clockNow() }));
    socket.on(EVENTS.raceEnd, (msg: RaceEndMsg) => dispatch({ type: 'raceEnd', msg }));
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [role, sessionId]);

  const emit = useCallback(<T = object>(event: string, payload: unknown = {}): Promise<Ack<T>> => {
    const socket = socketRef.current;
    return socket ? emitAck<T>(socket, event, payload) : Promise.resolve({ ok: false, error: 'network' });
  }, []);

  return { state, error, offline, emit };
}
