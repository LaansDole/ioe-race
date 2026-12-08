// Shared by the root scripts. Plain functions with injectable inputs so they can be tested on any OS.

/**
 * Whether a signal this process received should be passed on to its child.
 * On Windows Ctrl+C reaches every process on the console, the child included, and kill('SIGINT')
 * there ends the child at once, cutting its own shutdown short.
 */
export function forwardsSignal(signal, platform = process.platform) {
  return !(platform === 'win32' && signal === 'SIGINT');
}
