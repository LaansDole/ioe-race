// Runs the server (tsx watch, port 3000) and the client (Vite, port 5173) together.
// Plain Node so it works the same on macOS and Windows.
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';

const isWindows = process.platform === 'win32';
let stopping = false;

function run(args, env = process.env) {
  // pnpm is a .cmd shim on Windows, which Node only spawns through a shell. The arguments are constants.
  const child = spawn('pnpm', args, { stdio: 'inherit', shell: isWindows, env });
  child.on('exit', (code) => stop(code ?? 1));
  return child;
}

const children = [
  // Same database as `pnpm start` (C6): DB_PATH is resolved against the directory `pnpm dev` runs from,
  // default <repo>/data/ioe-race.db, not packages/server/data.
  run(['--filter', '@ioe-race/server', 'dev'], {
    ...process.env,
    DB_PATH: resolve(process.cwd(), process.env.DB_PATH ?? join('data', 'ioe-race.db')),
  }),
  run(['--filter', '@ioe-race/client', 'dev']),
];

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
