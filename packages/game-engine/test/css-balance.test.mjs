// Guard: every stylesheet in the web client must have balanced braces. One missing "}" (inside an @media block)
// silently scopes the rest of the sheet to that media query, e.g. the Hub only styled on small screens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = new URL('../../../apps/web-client/src/', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
function balance(css) { let depth = 0; for (const ch of css) { if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth < 0) return -1; } } return depth; }
function cssBlocks(file) {
  const s = readFileSync(file, 'utf8');
  if (file.endsWith('.css')) return [[file, s]];
  const out = []; const rx = /(?:const\s+[A-Z_]*CSS[A-Z_]*\s*=|textContent\s*=)\s*`/g; let m;
  while ((m = rx.exec(s))) { let i = rx.lastIndex, depth = 0, body = ''; for (; i < s.length; i++) { const ch = s[i]; if (ch === '`' && depth === 0) break; if (ch === '$' && s[i + 1] === '{') { depth++; i++; continue; } if (depth && ch === '{') depth++; else if (depth && ch === '}') { depth--; continue; } if (!depth) body += ch; } out.push([`${file}@${m.index}`, body]); }
  return out;
}
test('web-client stylesheets have balanced braces', () => {
  const files = walk(SRC).filter((f) => /\.(css|js)$/.test(f));
  let n = 0;
  for (const f of files) for (const [where, css] of cssBlocks(f)) { n++; assert.equal(balance(css), 0, `unbalanced braces in ${where.replace(SRC, '')}`); }
  assert.ok(n > 5);
});
