// One-command start for macOS, Windows and Linux: build the client, then run the server.
// Uses only `node` itself, so it never depends on sh, cmd.exe or PowerShell syntax.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { forwardsSignal } from './lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const clientDir = join(root, 'packages', 'client');
const serverDir = join(root, 'packages', 'server');
const viteBin = join(clientDir, 'node_modules', 'vite', 'bin', 'vite.js');

if (!existsSync(viteBin)) {
  console.error('Thiếu thư viện. Hãy chạy "pnpm install" trước. (Dependencies missing: run "pnpm install" first.)');
  process.exit(1);
}

/** Runs `node <args>` in `cwd` and outlives Ctrl+C until the child has exited; resolves with its exit code. */
function runNode(args, cwd, env = process.env) {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
    const forward = (signal) => {
      if (forwardsSignal(signal)) child.kill(signal);
    };
    process.on('SIGINT', forward);
    process.on('SIGTERM', forward);
    child.on('exit', (code, signal) => {
      process.off('SIGINT', forward);
      process.off('SIGTERM', forward);
      done(code ?? (signal ? 1 : 0));
    });
  });
}

const buildCode = await runNode([viteBin, 'build'], clientDir);
if (buildCode !== 0) process.exit(buildCode);

// The server runs in packages/server; keep DB_PATH relative to where `pnpm start` was run.
const env = {
  ...process.env,
  DB_PATH: resolve(process.cwd(), process.env.DB_PATH ?? join('data', 'ioe-race.db')),
};
process.exit(await runNode(['--import', 'tsx', 'src/main.ts'], serverDir, env));
