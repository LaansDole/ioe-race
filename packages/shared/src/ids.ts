/**
 * 16 hex characters of randomness. Uses getRandomValues, which (unlike
 * crypto.randomUUID) also works on plain-http LAN origins in browsers.
 */
export function newId(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
