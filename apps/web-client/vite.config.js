import { defineConfig } from 'vite';
import path from 'node:path';
import { pwaPrecache } from './pwa-precache.mjs';

export default defineConfig({
  base: './',
  plugins: [pwaPrecache()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../../packages/shared-data/src'),
      '@engine': path.resolve(__dirname, '../../packages/game-engine/src')
    }
  },
  server: { port: 5173 }
});
