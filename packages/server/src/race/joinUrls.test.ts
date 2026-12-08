import type { networkInterfaces } from 'node:os';
import { expect, it } from 'vitest';
import { joinUrls } from './joinUrls';

type Interfaces = ReturnType<typeof networkInterfaces>;
const nic = (address: string, family: 'IPv4' | 'IPv6', internal: boolean) => ({
  address,
  family,
  internal,
  netmask: '255.255.255.0',
  mac: '00:00:00:00:00:00',
  cidr: null,
});

it('lists one /play URL per non-internal IPv4 address', () => {
  const interfaces = {
    lo0: [nic('127.0.0.1', 'IPv4', true)],
    en0: [nic('fe80::1', 'IPv6', false), nic('192.168.1.20', 'IPv4', false)],
    en1: [nic('10.0.0.5', 'IPv4', false)],
  } as unknown as Interfaces;
  expect(joinUrls(3000, '012345', interfaces)).toEqual([
    'http://192.168.1.20:3000/play?pin=012345',
    'http://10.0.0.5:3000/play?pin=012345',
  ]);
});

it('falls back to localhost when there is no LAN address', () => {
  const interfaces = { lo0: [nic('127.0.0.1', 'IPv4', true)] } as unknown as Interfaces;
  expect(joinUrls(3100, '999999', interfaces)).toEqual(['http://localhost:3100/play?pin=999999']);
});
