// The sound manifest: every listed file is there, every weapon entry names a real card and a real sound.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CARDS, HEROES } from '../../shared-data/src/index.js';
import { RECIPES, isLead } from '../../../apps/web-client/src/match/recipes.js';
import { FILM_SPECS, planFilm } from '../../../apps/web-client/src/classic/fx/films.js';

const DIR = new URL('../../../apps/web-client/public/assets/audio/', import.meta.url), M = JSON.parse(fs.readFileSync(new URL('audio-manifest.json', DIR)));
test('audio manifest: files exist, weapons and voices point at real cards and sounds', () => {
  const bad = [], powers = new Set(Object.values(HEROES).map((h) => h.power && h.power.artKey));
  for (const [k, f] of Object.entries(M.sfx)) if (!fs.existsSync(new URL(f, DIR))) bad.push(`${k}: ${f}`);
  for (const [id, k] of Object.entries(M.weapons)) if ((!CARDS[id] && !powers.has(id)) || !M.sfx[k]) bad.push(`weapon ${id}: ${k}`);
  for (const [id, k] of [...Object.entries(M.spells), ...Object.entries(M.hits)]) if (!CARDS[id] || !RECIPES[k]) bad.push(`spell ${id}: ${k}`);
  for (const [id, v] of Object.entries(M.voices)) { if (!CARDS[id] && !HEROES[id]) bad.push(`voice ${id}`); for (const f of Object.values(v)) if (!fs.existsSync(new URL(f, DIR))) bad.push(`voice ${id}: ${f}`); }
  assert.deepEqual(bad, []);
});
test('every sound is our own: made by tools/make_own_sfx.py or tools/make_film_sfx.py, or one of our songs', () => { // packs cut from anime and games were taken out for good
  const root = new URL('../../../', import.meta.url), pub = new URL('apps/web-client/public/', root), src = (f) => fs.readFileSync(new URL('tools/' + f, root), 'utf8'), own = src('make_own_sfx.py'), film = src('make_film_sfx.py');
  const all = fs.readdirSync(pub, { recursive: true }).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.(mp3|ogg|wav|m4a)$/.test(f)); assert.ok(all.length > 80);
  assert.deepEqual(all.filter((f) => { const m = f.match(/^assets\/sfx\/(own|film)\/(?:film_)?(\w+)\.mp3$/); return m ? !(m[1] === 'own' ? new RegExp(`^${m[2]} = lambda`, 'm') : new RegExp(`^def ${m[2]}\\(`, 'm')).test(m[1] === 'own' ? own : film) : !['bgm_grave_conductor', 'bgm_highland'].some((b) => f === `assets/audio/bgm/${b}.mp3`); }), []);
});
test('layered recipes: built from measured clips, with one heavy low layer at most', () => {
  const root = new URL('../../../', import.meta.url), pub = new URL('apps/web-client/public/assets/', root), cat = new Map(JSON.parse(fs.readFileSync(new URL('tools/sfx-catalog.json', root))).map((c) => [c.file, c])), bad = [];
  const have = ['sfx', 'audio'].flatMap((d) => fs.readdirSync(new URL(d + '/', pub), { recursive: true }).filter((f) => f.endsWith('.mp3') && !/bgm[\\/]/.test(f)).map((f) => `${d}/${f.replace(/\\/g, '/')}`));
  assert.deepEqual([have.filter((f) => !cat.has(f)), [...cat.keys()].filter((f) => !have.includes(f))], [[], []], 'run python3 tools/analyze_sfx.py');
  for (const [id, r] of Object.entries(RECIPES)) {
    const L = r.layers, heavy = L.filter((l) => cat.get(l.file)?.sub_ratio >= 0.45 && !(l.hp >= 80)).map((l) => l.gain).sort((a, b) => b - a), blow = L.filter((l) => !isLead(r, l));
    if (L.length < 2 || L.length > 3 || L[0].delayMs !== 0 || r.name.length !== 2 || r.when.length !== 2) bad.push(`${id}: shape`);
    for (const l of L) { if (!cat.has(l.file)) bad.push(`${id}: ${l.file}`); if (!(l.gain > 0 && l.gain <= 1.5 && l.rate[0] >= 0.8 && l.rate[1] <= 1.2 && l.rate[1] - l.rate[0] >= 0.06 && l.rate[1] - l.rate[0] <= 0.121)) bad.push(`${id}: gain or rate`); }
    if (!blow.length || Math.min(...blow.map((l) => l.delayMs)) !== r.hit) bad.push(`${id}: hit is not where the blow starts`);
    if (heavy[1] > 0.7) bad.push(`${id}: two heavy low layers`);
    if (!L.some((l) => cat.get(l.file)?.centroid_hz > 2500)) bad.push(`${id}: nothing crisp`);
  }
  assert.deepEqual(bad, []);
});
test('a theme belongs to a real Hero, its song is there and its loop is a loop', async () => {
  const { THEMES, themeOf, partOf, enterAt } = await import(new URL('../../../apps/web-client/src/match/theme.js', import.meta.url));
  for (const [id, t] of Object.entries(THEMES)) { assert.ok(HEROES[id], id); const f = new URL('../../../apps/web-client/public/' + t.src, import.meta.url), sec = fs.statSync(f).size * 8 / 192000; assert.ok(t.from > 0 && t.to > t.from + 30 && t.to <= sec, `${id}: loop ends at ${t.to} of ${sec}`);
    if (t.jobs) { assert.equal(HEROES[id].tier, 1, `${id}: a growing song belongs to a 1st job`); for (const j of [1, 2, 3]) { const p = partOf(t, j); assert.ok(p.enter >= 0 && p.enter < p.to && p.to > p.from + 30 && p.to <= sec, `${id}: job ${j}`); assert.ok(Math.abs(((p.to - p.from) / t.bar) % 1) < 0.001, `${id}: job ${j} loops whole bars`); for (const now of [0.4, 33.33, 130.1]) { const at = enterAt(p, now); assert.ok(at >= p.enter && at < p.enter + t.bar && Math.abs((((at - now) / t.bar) % 1 + 1.5) % 1 - 0.5) < 0.001, 'the bar goes on'); } } } }
  assert.equal(themeOf(['swordsman', 'shadowmonarch']), THEMES.shadowmonarch); assert.equal(themeOf(['swordsman', 'thief']), null); assert.equal(themeOf([]), null);
});
test('the song steps back under a blow, and further under a harder one; clicks and voices never break it', async () => {
  const { duckDepth, makeDuck } = await import(new URL('../../../apps/web-client/src/match/theme.js', import.meta.url));
  assert.equal(duckDepth(0.05), 1); assert.ok(duckDepth(0.3) > duckDepth(0.6) && duckDepth(0.6) > duckDepth(1) && duckDepth(1.5) >= 0.3);
  const ev = [], duck = makeDuck({ cancelScheduledValues: (t) => { for (let i = ev.length; i--;) if (ev[i][1] >= t) ev.splice(i, 1); }, setTargetAtTime: (v, t) => ev.push([v, t]) });
  duck(1, 0.05); assert.equal(ev.length, 0); duck(1, 1); duck(1.1, 0.4); duck(1.02, 0.6); // three layers of one blow, not in order
  assert.equal(ev.at(-1)[0], 1, 'it always swells back'); assert.ok(ev.at(-1)[1] > 1.2); assert.equal(Math.min(...ev.map((e) => e[0])), duckDepth(1)); assert.equal(ev.filter((e) => e[0] === 1).length, 1);
  const s = fs.readFileSync(new URL('../../../apps/web-client/src/match/sound.js', import.meta.url), 'utf8'); assert.match(s, /BGM\.theme\.voice\(on\)/); assert.match(s, /out\(ac\)\.music/);
});
test('no monster Size anywhere: cards and Hero Powers have no Big bonus', () => {
  const all = [...Object.entries(CARDS), ...Object.entries(HEROES).map(([k, h]) => [k, h.power || {}])];
  assert.deepEqual(all.filter(([, d]) => /giantBonus/.test(JSON.stringify(d)) || /\b(Big|Small|Medium|Large) (targets?|minions?)\b|<b>Big<\/b>/.test(d.text || '')).map(([k]) => k), []);
});
test('high-resolution art: every file listed in HD exists', () => {
  const root = new URL('../../../', import.meta.url), man = JSON.parse(fs.readFileSync(new URL('packages/shared-data/src/assets-manifest.json', root)));
  const at = (d) => new URL('apps/web-client/public/assets/' + d, root), dirs = ['', 'ow/', 'jjk/', 'sk/', 'rz/', 'sl/']; // the loader looks in hd/ next to the small picture
  assert.deepEqual(man.HD.filter((f) => { const d = dirs.find((x) => fs.existsSync(at(x + f))); return d === undefined || !fs.existsSync(at(d + 'hd/' + f)); }), []);
});
test('painted cards: every picture a skin names exists, and no two cards share a name with an Overlord', () => {
  const root = new URL('../../../apps/web-client/', import.meta.url), src = fs.readFileSync(new URL('src/classic/cardSkin.js', root), 'utf8');
  const classes = [...src.match(/const CLASSES = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]); assert.deepEqual([...new Set(Object.values(CARDS).map((d) => d.cardClass || 'neutral'))].filter((k) => k !== 'neutral' && !classes.includes(k)), []);
  const files = [...classes, 'neutral', 'mvp', 'golden'].map((k) => `assets/frames/frame_${k}.webp`).concat(['mana', 'atk', 'hp', 'dur'].map((k) => `assets/frames/badge_${k}.webp`), 'assets/fonts/bitter-card.woff',
    [...src.matchAll(/still: '\/([^']+)', film: '\/([^']+)'/g)].flatMap((m) => [m[1], m[2] + '.webm', m[2] + '.mp4']));
  assert.ok(files.length >= 20); assert.deepEqual(files.filter((f) => !fs.existsSync(new URL('public/' + f, root))), []);
  const mvp = Object.entries(CARDS).filter(([k]) => k.startsWith('mvp_card_')); assert.deepEqual(mvp.filter(([k, d]) => Object.entries(CARDS).some(([j, e]) => j !== k && e.name === d.name)).map(([k]) => k), []);
});
test('finisher films: every film belongs to a real card, runs in order, and every sound it calls exists', async () => {
  const src = fs.readFileSync(new URL('../../../apps/web-client/src/classic/stage/film.js', import.meta.url), 'utf8'), of = [...src.match(/FILM_OF = \{(.*?)\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]), bad = [];
  for (const [id, film] of of) if (!CARDS[id] || !(FILM_SPECS[film]?.self ? CARDS[id].type === 'minion' && FILM_SPECS[film].title.length === 2 : HEROES[FILM_SPECS[film]?.hero])) bad.push(id);
  assert.deepEqual([...new Set(of.map(([, f]) => f))].sort(), Object.keys(FILM_SPECS).sort());
  const firsts = Object.values(FILM_SPECS).map((s) => s.beats[0][0]), lasts = Object.values(FILM_SPECS).map((s) => s.beats.at(-1)[0]); assert.equal(new Set(firsts).size, firsts.length, 'two films open alike'); assert.equal(new Set(lasts).size, lasts.length, 'two films end alike');
  const { BURSTS } = await import(new URL('../../../apps/web-client/src/classic/fx/ro.js', import.meta.url)); for (const [k, s] of Object.entries(FILM_SPECS)) if (s.burst && s.burst !== 'arise' && !BURSTS[s.burst]) bad.push(`${k}: burst ${s.burst}`); // an unknown one drew a black box
  for (const [id, brief] of Object.keys(FILM_SPECS).flatMap((k) => (FILM_SPECS[k].brief ? [[k, false], [k, true]] : [[k, false]]))) {
    const P = planFilm(id, brief); const more = FILM_SPECS[id].long ? 0.8 : 0; if (FILM_SPECS[id].lib && !(P.hit < (brief ? 1 : 2 + more) && P.end < (brief ? 1.4 : 2.5 + more))) bad.push(`${id}: too long`); if (!(P.name < P.unname && P.last < P.open && P.open <= P.hit + 0.2 && P.hit < P.end && P.end < 5.5)) bad.push(`${id}: order`); // under five and a half seconds
    for (const [t, name, key] of P.cues) if (!(t >= 0 && t < P.end) || (name === 'playRecipe' && !RECIPES[key]) || (name === 'cue' && !M.sfx[key])) bad.push(`${id}: ${name} ${key} at ${t}`);
  }
  assert.deepEqual(bad, []);
});
test('ranged attackers: every one is a real minion or weapon, and none of them is given a blade or a hammer to hit with', () => {
  const src = fs.readFileSync(new URL('../../../apps/web-client/src/classic/helpers.js', import.meta.url), 'utf8'), aim = [...src.match(/const AIM = \{([\s\S]*?)\n\};/)[1].matchAll(/(\w+): \['(\w+)'/g)];
  assert.ok(aim.length > 25); assert.deepEqual(aim.filter(([, id]) => !CARDS[id] || !['minion', 'weapon'].includes(CARDS[id].type)).map((m) => m[1]), []);
  assert.deepEqual(aim.filter(([, id]) => CARDS[id].type === 'minion' && ['hammer', 'sword', 'dagger', 'lance', 'claw'].includes(M.weapons[id])).map((m) => m[1]), []);
});
