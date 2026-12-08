import { randomInt } from 'node:crypto';

/** An integer in [0, 1_000_000) from the OS random source: a PIN must not be predictable from earlier PINs. */
export const randomPin = (): number => randomInt(1_000_000);

/** A 6-digit, zero-padded PIN not in `taken` (the PINs of sessions that have not ended). */
export function generatePin(taken: ReadonlySet<string>, draw: () => number = randomPin): string {
  for (;;) {
    const pin = String(draw()).padStart(6, '0');
    if (!taken.has(pin)) return pin;
  }
}
