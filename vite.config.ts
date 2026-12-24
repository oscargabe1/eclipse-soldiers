import { defineConfig } from 'vitest/config';

export default defineConfig(({ command }) => ({
  // GitHub Pages sirve el sitio en /eclipse-soldiers/. En desarrollo sigue en /.
  base: command === 'build' ? '/eclipse-soldiers/' : '/',
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}));
