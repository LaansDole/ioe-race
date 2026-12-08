import { once } from 'node:events';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { loadConfig } from './config';
import { listen } from './listen';

describe('listen', () => {
  it('rejects a second listen on a busy port with a bilingual message naming the port and PORT', async () => {
    const blocker = createServer().listen(0, '127.0.0.1');
    await once(blocker, 'listening');
    const { port } = blocker.address() as AddressInfo;
    const app = await createApp({ ...loadConfig({ DB_PATH: ':memory:' }), port, host: '127.0.0.1' });
    try {
      const failure = listen(app.fastify, port, '127.0.0.1');
      await expect(failure).rejects.toThrow(`Cổng ${port} đang được dùng`);
      await expect(failure).rejects.toThrow(`Port ${port} is already in use`);
      await expect(failure).rejects.toThrow(/PORT=/);
    } finally {
      await app.close();
      blocker.close();
      await once(blocker, 'close');
    }
  });
});
