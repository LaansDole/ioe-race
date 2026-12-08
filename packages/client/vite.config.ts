import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The API port: scripts/dev.mjs hands the same PORT to the server and to Vite.
const server = `http://localhost:${process.env.PORT ?? 3000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // Listen on the LAN too, so a phone can open the dev build during development.
    host: true,
    proxy: {
      '/api': server,
      '/socket.io': { target: server, ws: true },
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    unstubGlobals: true,
    // Without this vitest stubs every .css import to '', including the ?raw imports tokens.test.ts reads.
    css: true,
  },
});
