import { act } from '@testing-library/react';
import type { Socket } from 'socket.io-client';
import type { Ack, SocketAuth } from '@ioe-race/shared';

type Handler = (...args: unknown[]) => void;

export interface Emitted {
  event: string;
  payload: unknown;
  ack: ((res: Ack<object>) => void) | undefined;
  replied: boolean;
}

/**
 * Stands in for a socket.io-client Socket. Client code calls on/off/emit/disconnect;
 * the test plays the server with serverConnect, serverEmit and reply.
 */
export class FakeSocket {
  readonly auth: SocketAuth;
  connected = false;
  readonly emitted: Emitted[] = [];
  private readonly handlers = new Map<string, Set<Handler>>();

  constructor(auth: SocketAuth) {
    this.auth = auth;
  }

  on(event: string, handler: Handler): this {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
    return this;
  }

  off(event?: string, handler?: Handler): this {
    if (event === undefined) this.handlers.clear();
    else if (handler === undefined) this.handlers.delete(event);
    else this.handlers.get(event)?.delete(handler);
    return this;
  }

  emit(event: string, payload?: unknown, ack?: (res: Ack<object>) => void): this {
    this.emitted.push({ event, payload, ack, replied: false });
    return this;
  }

  disconnect(): this {
    this.connected = false;
    return this;
  }

  /** Test side: the transport connected. */
  serverConnect(): void {
    this.connected = true;
    this.deliver('connect');
  }

  /** Test side: the transport dropped. */
  serverDisconnect(reason = 'transport close'): void {
    this.connected = false;
    this.deliver('disconnect', reason);
  }

  /** Test side: the server sent `event`. */
  serverEmit(event: string, payload?: unknown): void {
    this.deliver(event, payload);
  }

  /** Emits of `event` by the client, oldest first. */
  sent(event: string): Emitted[] {
    return this.emitted.filter((e) => e.event === event);
  }

  /** Test side: acknowledge the oldest unanswered emit of `event`. */
  async reply(event: string, res: Ack<Record<string, unknown>>): Promise<void> {
    const pending = this.emitted.find((e) => e.event === event && !e.replied);
    if (!pending?.ack) throw new Error(`no pending ${event} emit`);
    pending.replied = true;
    const ack = pending.ack;
    await act(async () => {
      ack(res);
    });
  }

  private deliver(event: string, ...args: unknown[]): void {
    act(() => {
      for (const handler of [...(this.handlers.get(event) ?? [])]) handler(...args);
    });
  }
}

export const sockets: FakeSocket[] = [];

/** Drop-in replacement for connectSocket inside vi.mock factories. */
export function fakeConnect(auth: SocketAuth): Socket {
  const socket = new FakeSocket(auth);
  sockets.push(socket);
  return socket as unknown as Socket;
}

export function lastSocket(): FakeSocket {
  const socket = sockets.at(-1);
  if (!socket) throw new Error('no socket connected');
  return socket;
}

export function resetSockets(): void {
  sockets.length = 0;
}
