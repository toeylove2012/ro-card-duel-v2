import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../../packages/shared-data/src'),
      '@engine': path.resolve(__dirname, '../../packages/game-engine/src')
    }
  },
  server: { port: 5173 }
});
