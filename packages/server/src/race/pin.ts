/** A 6-digit, zero-padded PIN not in `taken` (the PINs of sessions that have not ended). */
export function generatePin(taken: ReadonlySet<string>, rng: () => number): string {
  for (;;) {
    const pin = String(Math.floor(rng() * 1_000_000)).padStart(6, '0');
    if (!taken.has(pin)) return pin;
  }
}
