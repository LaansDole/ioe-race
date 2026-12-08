import { expect, it } from 'vitest';
import { qrPath } from './qr';

it('encodes a join URL as a square of dark modules, deterministically', () => {
  const url = 'http://192.168.1.5:3000/play?pin=123456';
  const { size, d } = qrPath(url);
  expect(size).toBeGreaterThanOrEqual(21);
  expect((size - 17) % 4).toBe(0); // QR version v has 17 + 4v modules
  expect(d.startsWith('M0 0h1v1h-1z')).toBe(true); // top-left finder pattern corner is dark
  expect(qrPath(url).d).toBe(d);
});
