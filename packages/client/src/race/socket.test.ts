import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../test/fakeSocket';
import { emitAck } from './socket';

afterEach(() => vi.useRealTimers());

describe('emitAck', () => {
  it('resolves with the server acknowledgement', async () => {
    const socket = new FakeSocket({ role: 'player' });
    const pending = emitAck<{ playerToken: string }>(socket, 'join', { pin: '123456', nickname: 'Minh' });
    expect(socket.sent('join')[0].payload).toEqual({ pin: '123456', nickname: 'Minh' });
    await socket.reply('join', { ok: true, playerToken: 'tok' });
    await expect(pending).resolves.toEqual({ ok: true, playerToken: 'tok' });
  });

  it('resolves a network error when the server never acknowledges', async () => {
    vi.useFakeTimers();
    const socket = new FakeSocket({ role: 'player' });
    const pending = emitAck(socket, 'answer', {}, 1000);
    vi.advanceTimersByTime(1000);
    await expect(pending).resolves.toEqual({ ok: false, error: 'network' });
  });
});
