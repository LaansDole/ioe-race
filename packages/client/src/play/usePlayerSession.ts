import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { EVENTS } from '@ioe-race/shared';
import type {
  AnswerInput,
  CountdownMsg,
  FinishedMsg,
  JoinAck,
  QuestionMsg,
  RaceEndMsg,
  ResultMsg,
  ResumeAck,
  StateMsg,
} from '@ioe-race/shared';
import { forgetsToken, initialPlayerState, playerReducer, type PlayerState } from '../race/playerStore';
import { connectSocket, emitAck, type Socket } from '../race/socket';
import { clockNow } from '../race/useClock';

export const PLAYER_KEY = 'vedich.player';

export interface StoredPlayer {
  pin: string;
  playerToken: string;
  /** Shown in the "continue as" prompt. Absent in entries stored before that prompt existed. */
  nickname?: string;
}

export function loadStoredPlayer(): StoredPlayer | null {
  try {
    const v = JSON.parse(localStorage.getItem(PLAYER_KEY) ?? 'null') as Partial<StoredPlayer> | null;
    return v && typeof v.pin === 'string' && typeof v.playerToken === 'string' 
      ? { pin: v.pin, playerToken: v.playerToken, ...(typeof v.nickname === 'string' ? { nickname: v.nickname } : {}) }
      : null;
  } catch {
    return null;
  }
}

function forgetPlayer(): void {
  localStorage.removeItem(PLAYER_KEY);
}

export interface PlayerSession {
  state: PlayerState;
  join(pin: string, nickname: string): Promise<void>;
  answer(questionId: string, answer: AnswerInput): Promise<boolean>;
  reset(): void;
  /** A stored player found on page load that the student has not confirmed yet (shared phones). */
  pendingResume: StoredPlayer | null;
  continueResume(): void;
  joinAsNew(): void;
}

export function usePlayerSession(): PlayerSession {
  const [state, dispatch] = useReducer(playerReducer, initialPlayerState);
  const socketRef = useRef<Socket | null>(null);
  // A fresh page load with a named stored player asks first: on a shared phone it may be someone else's.
  // A reconnect within this page, or an entry without a name to show, resumes without asking.
  const [pendingResume, setPendingResume] = useState(() => {
    const stored = loadStoredPlayer();
    return stored?.nickname ? stored : null;
  });
  const asking = useRef(pendingResume !== null);

  const resume = useCallback((socket: Socket) => {
    const stored = loadStoredPlayer();
    if (!stored) return;
    void emitAck<ResumeAck>(socket, EVENTS.resume, { playerToken: stored.playerToken }).then((ack) => {
      if (ack.ok) {
        dispatch({ type: 'resumed', ack, at: clockNow() });
        return;
      }
      if (forgetsToken(ack.error)) forgetPlayer();
      // A network timeout keeps the token; the next reconnect tries again.
      if (ack.error !== 'network') dispatch({ type: 'resumeFailed', error: ack.error });
    });
  }, []);

  useEffect(() => {
    const socket = connectSocket({ role: 'player' });
    socketRef.current = socket;

    socket.on('connect', () => {
      dispatch({ type: 'connection', online: true });
      if (!asking.current) resume(socket);
    });
    socket.on('disconnect', () => dispatch({ type: 'connection', online: false }));
    socket.on(EVENTS.countdown, (msg: CountdownMsg) => dispatch({ type: 'countdown', msg, at: clockNow() }));
    socket.on(EVENTS.state, (msg: StateMsg) => dispatch({ type: 'state', msg, at: clockNow() }));
    socket.on(EVENTS.question, (msg: QuestionMsg) => dispatch({ type: 'question', msg, at: clockNow() }));
    socket.on(EVENTS.result, (msg: ResultMsg) => {
      if (!msg.correct) navigator.vibrate?.(30);
      dispatch({ type: 'result', msg, at: clockNow() });
    });
    socket.on(EVENTS.finished, (msg: FinishedMsg) => dispatch({ type: 'finished', msg }));
    socket.on(EVENTS.raceEnd, (msg: RaceEndMsg) => {
      forgetPlayer();
      dispatch({ type: 'raceEnd', msg });
    });
    socket.on(EVENTS.kicked, () => {
      forgetPlayer();
      dispatch({ type: 'kicked' });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [resume]);

  const continueResume = useCallback(() => {
    asking.current = false;
    setPendingResume(null);
    const socket = socketRef.current;
    if (socket?.connected) resume(socket); // otherwise the connect handler resumes
  }, [resume]);

  const joinAsNew = useCallback(() => {
    asking.current = false;
    forgetPlayer();
    setPendingResume(null);
  }, []);

  const join = useCallback(async (pin: string, nickname: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    const ack = await emitAck<JoinAck>(socket, EVENTS.join, { pin, nickname });
    if (!ack.ok) {
      dispatch({ type: 'joinFailed', error: ack.error });
      return;
    }
    localStorage.setItem(PLAYER_KEY, JSON.stringify({ pin, playerToken: ack.playerToken, nickname: ack.player.nickname } satisfies StoredPlayer));
    dispatch({ type: 'joined', ack, at: clockNow() });
  }, []);

  const answer = useCallback(async (questionId: string, answer: AnswerInput) => {
    const socket = socketRef.current;
    if (!socket) return false;
    return (await emitAck(socket, EVENTS.answer, { questionId, answer })).ok;
  }, []);

  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  return { state, join, answer, reset, pendingResume, continueResume, joinAsNew };
}
