// The service worker keeps pictures and sounds by their name, for good (public/sw.js MEDIA_CACHE). A file replaced under its old name is never seen
// by anyone who has played before. This list remembers what every name stands for; packages/game-engine/test/media-lock.test.mjs compares.
//   node tools/media_lock.mjs   adds new files, forgets deleted ones, and refuses a changed file unless MEDIA_CACHE was bumped
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), pub = path.join(root, 'apps/web-client/public');
export const LOCK = path.join(root, 'packages/game-engine/test/media-lock.json');
export function scan() {
  const files = {}, walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav)$/i.test(e.name)) files[path.relative(pub, p).split(path.sep).join('/')] = createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 10); } };
  walk(pub); return { cache: fs.readFileSync(path.join(pub, 'sw.js'), 'utf8').match(/MEDIA_CACHE = '([^']+)'/)[1], files };
}
export const changed = (old, now) => (old.cache !== now.cache ? [] : Object.keys(now.files).filter((f) => old.files[f] && old.files[f] !== now.files[f]));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = scan(), old = fs.existsSync(LOCK) ? JSON.parse(fs.readFileSync(LOCK, 'utf8')) : { cache: now.cache, files: {} }, bad = changed(old, now);
  if (bad.length) { console.error(`replaced under the same name: ${bad.join(', ')}\nGive them a new name, or bump MEDIA_CACHE in public/sw.js (everybody loads everything again).`); process.exit(1); }
  fs.writeFileSync(LOCK, JSON.stringify({ cache: now.cache, files: Object.fromEntries(Object.entries(now.files).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 0).replace(/","/g, '",\n"') + '\n'); console.log(Object.keys(now.files).length, 'files');
}
