import { defineConfig } from 'vitest/config';

export default defineConfig(() => ({
  // El servidor de salas entrega el juego en la raíz del dominio.
  base: '/',
  server: {
    // Con `npm run dev`, el WebSocket va al servidor de salas (`npm run server`).
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } },
  },
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    environment: 'node',
  },
}));
