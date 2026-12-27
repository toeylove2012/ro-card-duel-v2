// Stairbound is a world of its own (GEMINI.md section 1): nothing a player can read may use a name out of another game or an anime.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../../../', import.meta.url), read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const OLD = /\bRO\b|Ragnarok|Hearthstone|Prontera|Geffen|Morroc|Payon|Juperos|Midgar|Lugunica|Zeny|Kafra|Poring|Peco|Amistr|Eddga|Phreeoni|Randgris|Entweihen|Naght|Gojo|Sukuna|Subaru|Jinwoo|Emilia|Nanami|Crusch|Six Eyes|Domain Expansion|Malevolent|Hollow Purple|Return by Death|Arise!|Jujutsu|Re:Zero|Solo Leveling|Divine Shield|Windfury|\bOutcast\b|\bMVP\b|Endless Tower|Asura|Guillotine|Sonic Blow|Magnum Break|Mammonite|โพริ่ง|โกโจ|สุคุนะ|จินอู|ปรอนเทรา|ริคุกัน|อาณาเขต|มุเก็น/;
const SHOWN = new Set(['name', 'nameTH', 'text', 'textTH', 'flavor', 'flavorTH', 'className', 'classNameTH', 'path', 'tags', 'p2Name', 'p2NameTH', 'p2Desc', 'p2DescTH', 'etSource', 'desc', 'tag', 'tagTH', 'title', 'etFloorLabel', 'etTier', 'etTierTH']);
const walk = (o, key, at, out) => { if (typeof o === 'string') { if (SHOWN.has(key) && OLD.test(o)) out.push(`${at}: ${o}`); } else if (Array.isArray(o)) o.forEach((v) => walk(v, key, at, out)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, k, `${at}.${k}`, out); return out; };

test('own world: no card, Hero or quest carries a name out of another work', () => {
  for (const f of ['cards', 'heroes', 'quests']) assert.deepEqual(walk(JSON.parse(read(`packages/shared-data/src/${f}.json`)), '', f, []), []);
});
test('own world: no line of the interface, the page or the log does either', () => {
  const files = [], dir = (d) => { for (const e of fs.readdirSync(new URL(d, root), { withFileTypes: true })) { if (e.isDirectory()) dir(`${d}${e.name}/`); else if (e.name.endsWith('.js')) files.push(d + e.name); } };
  dir('apps/web-client/src/'); dir('packages/game-engine/src/'); const bad = [];
  // the pairs [EN, TH], U('EN', 'TH') and L('EN', 'TH'), and what the engine writes in the log
  for (const f of files) read(f).split('\n').forEach((l, i) => { const s = l.replace(/(^|\s)\/\/.*$/, ''); for (const m of s.matchAll(/(?:\b[UL]\(|\[)\s*(['`"])((?:\\.|(?!\1).)*)\1\s*,\s*(['`"])((?:\\.|(?!\3).)*)\3|note\(g, (`)((?:\\.|[^`])*)`/g)) { const t = [m[2], m[4], m[6]].filter(Boolean).join(' | '); if (OLD.test(t.replace(/\$\{[^}]*\}/g, '').replace(/\b(?:ro|spend)[A-Z]\w*/g, ''))) bad.push(`${f}:${i + 1} ${t.slice(0, 120)}`); } });
  assert.deepEqual(bad, []); for (const p of ['apps/web-client/index.html', 'apps/web-client/public/manifest.json']) assert.doesNotMatch(read(p).replace(/<!--[\s\S]*?-->/g, ''), /RO Card|Ragnarok|Hearthstone/i, p);
});
