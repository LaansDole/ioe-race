import { networkInterfaces } from 'node:os';

/** `http://<ipv4>:<port>/play?pin=<pin>` for every LAN IPv4 address, else localhost. */
export function joinUrls(
  port: number,
  pin: string,
  interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces(),
): string[] {
  const ips = Object.values(interfaces)
    .flatMap((list) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
  return (ips.length > 0 ? ips : ['localhost']).map((host) => `http://${host}:${port}/play?pin=${pin}`);
}
