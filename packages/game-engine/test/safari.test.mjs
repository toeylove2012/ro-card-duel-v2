import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pwaPrecache } from '../../../apps/web-client/pwa-precache.mjs';

const root = new URL('../../../', import.meta.url).pathname, client = path.join(root, 'apps/web-client');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

test('safari: no regular expression uses a lookbehind (a SyntaxError before Safari 16.4)', () => {
  const src = [path.join(client, 'src'), path.join(client, 'public/sw.js'), path.join(root, 'packages/game-engine/src'), path.join(root, 'packages/shared-data/src')].flatMap((p) => (fs.statSync(p).isDirectory() ? walk(p) : [p])).filter((f) => f.endsWith('.js'));
  assert.deepEqual(src.filter((f) => /\(\?<[!=]/.test(fs.readFileSync(f, 'utf8'))), []);
});
test('safari: the service worker never downloads a video ahead', () => {
  const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-pwa-')), dist = path.join(root2, 'dist'); fs.mkdirSync(path.join(dist, 'assets/anim'), { recursive: true });
  fs.copyFileSync(path.join(client, 'public/sw.js'), path.join(dist, 'sw.js'));
  for (const f of ['index.html', 'assets/app.js', 'assets/anim/a.mp4', 'assets/anim/a.webm', 'assets/anim/a.webp', 'assets/s.mp3']) fs.writeFileSync(path.join(dist, f), f);
  const p = pwaPrecache(), log = console.log; console.log = () => {}; try { p.configResolved({ root: root2, build: { outDir: 'dist' } }); p.closeBundle(); } finally { console.log = log; }
  const sw = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8'), list = (n) => JSON.parse(sw.match(new RegExp(`const ${n} = (\\[.*?\\]);`))[1]);
  assert.ok(list('SHELL').includes('./assets/app.js')); assert.ok(list('MEDIA').includes('./assets/s.mp3'));
  assert.deepEqual([...list('SHELL'), ...list('MEDIA')].filter((f) => /\.(mp4|webm)$/.test(f)), []);
  fs.rmSync(root2, { recursive: true });
});
