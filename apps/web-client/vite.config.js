import { defineConfig } from 'vite';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pwaPrecache } from './pwa-precache.mjs';

// Version shown in the app (Hub corner + ⚙ menu): <major.minor from package.json>.<build number> · <commit>
// The build number is the GitHub Actions run number on CI (one per deploy), else the local commit count.
const git = (cmd) => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const MAJOR_MINOR = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version.split('.').slice(0, 2).join('.');
const BUILD_NO = process.env.GITHUB_RUN_NUMBER || git('git rev-list --count HEAD') || '0';
const COMMIT = (process.env.GITHUB_SHA || git('git rev-parse HEAD')).slice(0, 7);

export default defineConfig({
  base: './',
  plugins: [pwaPrecache()],
  define: {
    __APP_VERSION__: JSON.stringify(`${MAJOR_MINOR}.${BUILD_NO}`),
    __APP_COMMIT__: JSON.stringify(COMMIT),
    __APP_BUILT__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC')
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../../packages/shared-data/src'),
      '@engine': path.resolve(__dirname, '../../packages/game-engine/src')
    }
  },
  server: { port: 5173 }
});
