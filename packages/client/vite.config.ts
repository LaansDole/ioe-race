import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The API port: scripts/dev.mjs hands the same PORT to the server and to Vite.
const server = `http://localhost:${process.env.PORT ?? 3000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // This machine only. Through the proxy every request reaches the API from loopback, so a
    // LAN-wide dev server would share one login lockout among all devices. VEDICH_DEV_LAN=1 opens
    // it for a phone on the same network.
    host: process.env.VEDICH_DEV_LAN === '1' ? true : 'localhost',
    proxy: {
      // xfwd adds x-forwarded-for; the setup route refuses a request forwarded for another device.
      '/api': { target: server, xfwd: true },
      '/socket.io': { target: server, ws: true, xfwd: true },
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    unstubGlobals: true,
    // Race clocks read performance.now() (clockNow); vi.useFakeTimers() must drive it along with Date.
    fakeTimers: { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] },
    // Without this vitest stubs every .css import to '', including the ?raw imports tokens.test.ts reads.
    css: true,
  },
});
