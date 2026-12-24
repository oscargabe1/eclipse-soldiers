import { defineConfig } from 'vitest/config';

export default defineConfig(({ command }) => ({
  // GitHub Pages y el servidor de salas sirven el juego en /eclipse-soldiers/. En desarrollo sigue en /.
  base: command === 'build' ? '/eclipse-soldiers/' : '/',
  server: {
    // Con `npm run dev`, el WebSocket va al servidor de salas (`npm run server`).
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } },
  },
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    environment: 'node',
  },
}));
