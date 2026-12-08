// Shared by the root scripts. Plain functions with injectable inputs so they can be tested on any OS.
import { join, resolve } from 'node:path';

/**
 * Whether a signal this process received should be passed on to its child.
 * On Windows Ctrl+C reaches every process on the console, the child included, and kill('SIGINT')
 * there ends the child at once, cutting its own shutdown short.
 */
export function forwardsSignal(signal, platform = process.platform) {
  return !(platform === 'win32' && signal === 'SIGINT');
}

/**
 * The database file every root script uses: DB_PATH resolved against the directory the command was
 * run from, default <that directory>/data/ioe-race.db.
 */
export function dbPath(cwd = process.cwd(), env = process.env) {
  return resolve(cwd, env.DB_PATH ?? join('data', 'ioe-race.db'));
}
