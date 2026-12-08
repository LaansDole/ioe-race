// Runs the server (tsx, port PORT or 3000, restarted on change) and the client (Vite, port 5173) together.
// Plain Node so it works the same on macOS and Windows.
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { join, resolve } from 'node:path';

const serverDir = resolve('packages', 'server');
let stopping = false;
let restarting = false;
// A server that dies on its first start (busy port, bad PORT) ends `pnpm dev`: Vite must not keep
// proxying /api to whatever else owns the port. After an edit-triggered restart a crash only waits
// for the next edit. This is why the server is not run under `tsx watch`, which never exits.
let edited = false;

const serverEnv = {
  ...process.env,
  // Same database as `pnpm start` (C6): DB_PATH is resolved against the directory `pnpm dev` runs from,
  // default <repo>/data/ioe-race.db, not packages/server/data.
  DB_PATH: resolve(process.cwd(), process.env.DB_PATH ?? join('data', 'ioe-race.db')),
};

function startServer() {
  // Node directly (no pnpm, no shell), so kill() reaches the server itself on every platform.
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: serverDir,
    stdio: 'inherit',
    env: serverEnv,
  });
  child.on('exit', (code) => {
    if (stopping) return;
    if (restarting) {
      restarting = false;
      server = startServer();
    } else if (!edited) stop(code ?? 1);
  });
  return child;
}

let server = startServer();

// Vite's own entry file under Node, like the server: through pnpm (a .cmd shim on Windows) kill() would
// end only the cmd.exe wrapper and leave Vite holding port 5173.
const client = spawn(process.execPath, [join('node_modules', 'vite', 'bin', 'vite.js')], {
  cwd: resolve('packages', 'client'),
  stdio: 'inherit',
});
client.on('exit', (code) => stop(code ?? 1));

let debounce;
const watchers = [join(serverDir, 'src'), resolve('packages', 'shared', 'src')].map((dir) =>
  watch(dir, { recursive: true }, () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      if (stopping) return;
      edited = true;
      if (server.exitCode === null && server.signalCode === null) {
        restarting = true;
        server.kill();
      } else if (!restarting) server = startServer();
    }, 100);
  }),
);

function stop(code) {
  if (stopping) return;
  stopping = true;
  clearTimeout(debounce);
  for (const watcher of watchers) watcher.close();
  for (const child of [server, client]) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
