import { setTimeout as sleep } from 'node:timers/promises';
import { io as ioClient, type Socket } from 'socket.io-client';
import {
  RATE_LIMIT_MS,
  type Ack,
  type FinishedMsg,
  type JoinAck,
  type QuestionMsg,
  type Quiz,
  type SocketAuth,
} from '@ioe-race/shared';
import { correctAnswer, wrongAnswer } from '@ioe-race/shared/testing';
import type { TestApp } from './testApp';

export type TestSocket = Socket & { received: { event: string; args: unknown[] }[] };

const opened = new Set<Socket>();

export function closeAll(): void {
  for (const s of opened) s.close();
  opened.clear();
}

export function connectAs(url: string, auth: SocketAuth, cookie?: string): Promise<TestSocket> {
  const socket = Object.assign(
    ioClient(url, {
      auth,
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      autoConnect: false,
      extraHeaders: cookie ? { cookie } : undefined,
    }),
    { received: [] as TestSocket['received'] },
  );
  socket.onAny((event: string, ...args: unknown[]) => socket.received.push({ event, args }));
  opened.add(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err: Error) => {
      socket.close();
      reject(err);
    });
    socket.connect();
  });
}

export const connectPlayer = (url: string) => connectAs(url, { role: 'player' });
export const connectScreen = (url: string, sessionId: string) => connectAs(url, { role: 'screen', sessionId });
export const connectTeacher = (url: string, sessionId: string, cookie: string) =>
  connectAs(url, { role: 'teacher', sessionId }, cookie);

export async function emitAck<T = object>(socket: TestSocket, event: string, payload: unknown): Promise<Ack<T>> {
  const ack = (await socket.timeout(2_000).emitWithAck(event, payload)) as Ack<T>;
  socket.received.push({ event: `ack:${event}`, args: [ack] });
  return ack;
}

export function waitFor<T = unknown>(
  socket: TestSocket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  from = 0,
): Promise<T> {
  const seen = socket.received.slice(from).find((e) => e.event === event && predicate(e.args[0] as T));
  if (seen) return Promise.resolve(seen.args[0] as T);
  return new Promise((resolve, reject) => {
    const handler = (payload: T) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timed out waiting for "${event}"`));
    }, 5_000);
    socket.on(event, handler);
  });
}

export async function hostSession(t: TestApp, quizId: string): Promise<{ sessionId: string; pin: string }> {
  const res = await fetch(`${t.url}/api/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: t.cookie },
    body: JSON.stringify({ quizId }),
  });
  if (res.status !== 200) throw new Error(`POST /api/sessions: ${res.status} ${await res.text()}`);
  return (await res.json()) as { sessionId: string; pin: string };
}

export async function joinAs(url: string, pin: string, nickname: string): Promise<{ socket: TestSocket; ack: JoinAck }> {
  const socket = await connectPlayer(url);
  const ack = await emitAck<JoinAck>(socket, 'join', { pin, nickname });
  if (!ack.ok) throw new Error(`join refused: ${ack.error}`);
  return { socket, ack };
}

export function autoPlay(socket: TestSocket, quiz: Quiz, opts: { wrongFirst?: boolean } = {}): Promise<FinishedMsg> {
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  const missed = new Set<number>();
  let lastAt = 0;
  let over = false;
  return new Promise((resolve, reject) => {
    socket.on('raceEnd', () => {
      over = true;
    });
    socket.on('finished', (msg: FinishedMsg) => resolve(msg));
    socket.on('question', (msg: QuestionMsg) => {
      const q = byId.get(msg.question.id);
      if (!q) return reject(new Error(`unknown question ${msg.question.id}`));
      const wrong = opts.wrongFirst === true && !missed.has(msg.barrierIndex);
      if (wrong) missed.add(msg.barrierIndex);
      const answer = wrong ? wrongAnswer(q) : correctAnswer(q);
      const send = async (): Promise<void> => {
        const wait = RATE_LIMIT_MS + 30 - (Date.now() - lastAt);
        if (wait > 0) await sleep(wait);
        if (over || !socket.connected) return;
        lastAt = Date.now();
        const ack = await emitAck(socket, 'answer', { questionId: q.id, answer });
        if (ack.ok) return;
        if (ack.error === 'not_running' || ack.error === 'rate_limited') {
          await sleep(100);
          return send();
        }
        throw new Error(`answer refused: ${ack.error}`);
      };
      send().catch((err: unknown) => {
        if (socket.connected) reject(err);
      });
    });
  });
}
