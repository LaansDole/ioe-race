import { io, type Socket } from 'socket.io-client';
import type { Ack, SocketAuth } from '@ioe-race/shared';

export type { Socket };

export const ACK_TIMEOUT_MS = 8000;

/** Same-origin connection; Vite proxies /socket.io in dev, Fastify serves it in production. */
export function connectSocket(auth: SocketAuth): Socket {
  return io({ auth });
}

/** The part of a socket emitAck needs; satisfied by Socket and by the test FakeSocket. */
export interface AckEmitter {
  emit(event: string, ...args: unknown[]): unknown;
}

/** Emit with an acknowledgement. A missing ack becomes { ok: false, error: 'network' }. */
export function emitAck<T = object>(
  socket: AckEmitter,
  event: string,
  payload: unknown,
  timeoutMs = ACK_TIMEOUT_MS,
): Promise<Ack<T>> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, error: 'network' }), timeoutMs);
    socket.emit(event, payload, (res: Ack<T>) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}
