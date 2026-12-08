import { networkInterfaces } from 'node:os';
import { createApp } from './app';
import { loadConfig } from './config';
import { listen } from './listen';

const config = loadConfig();
const app = await createApp(config);
try {
  await listen(app.fastify, config.port, config.host);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

const ips = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((i) => i.family === 'IPv4' && !i.internal)
  .map((i) => i.address);
for (const ip of ips.length > 0 ? ips : ['localhost']) console.log(`Về Đích: http://${ip}:${config.port}`);

const shutdown = () => {
  void app.close().then(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
