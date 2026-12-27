// numbers on the cards in hand: Spell Damage in the text (EN + TH), and Hearthstone-style hand buffs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { setLangRaw, thCardText, TH_KEYWORDS } from '../../../apps/web-client/src/classic/i18n_data.js';
import { cardKeywords, kwOf, TEXT_KW } from '../../../apps/web-client/src/classic/keywords.js';
import { liveText, keepWords, thaiWords, brokenPiece } from '../../../apps/web-client/src/classic/cardText.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';

const FILL = Array(30).fill('rz_tok_wisp');
const game = (cards = CARDS, hero0 = 'mage' in HEROES ? 'mage' : Object.keys(HEROES)[0]) => {
  const g = E.createGame({ cards, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0, hero1: 'archer', seed: 5, deck0: FILL, deck1: FILL });
  for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.mana = p.maxMana = 10; }
  g.active = 0; g.events = []; return g;
};
const give = (g, side, id) => { const c = { uid: g.uid++, id }; g.players[side].hand.push(c); return c; };
const minion = (g, side, o = {}) => { const m = { uid: g.uid++, id: 'rz_tok_wisp', side, name: 'Wisp', isLocation: false, atk: 1, hp: 30, maxHp: 30, attacks: 1, sick: false, frozen: false, thorns: 0, spellDmg: 0, dr: null, ...o }; g.players[side].board.push(m); return m; };

test('live numbers: what the card says is what the spell deals', () => {
  for (const sd of [0, 3]) for (const [id, amount] of [['mg_light_b', 3], ['mg_fire_ball', 2], ['mg_jupitel', 5]]) {
    const g = game(), foe = minion(g, 1); if (sd) minion(g, 0, { spellDmg: sd });
    assert.deepEqual(E.liveNumbers(g, 0, CARDS[id]), [{ base: amount, now: amount + sd }], id);
    give(g, 0, id); E.playCard(g, 0, 0, CARDS[id].target ? { side: 1, kind: 'minion', uid: foe.uid } : null);
    assert.equal(30 - foe.hp, amount + sd, `${id} with +${sd}`);
  }
});

test('live numbers: every number is found in the English and the Thai text', () => {
  const g = game(); minion(g, 0, { spellDmg: 40 }); g.players[0].totalMemorySpent = 40;
  const missing = [];
  const defs = [...Object.entries(CARDS), ...Object.entries(HEROES).flatMap(([k, h]) => [h.power, h.phase2Power, h.domainPower].filter(Boolean).map((p) => ['power ' + k, { ...p, type: 'power' }]))];
  for (const [id, d] of defs) {
    const nums = E.liveNumbers(g, 0, d); if (!nums.length) continue;
    for (const [lang, txt] of [['EN', d.text || ''], ['TH', (setLangRaw('th'), d.textTH || thCardText(d.text || ''))]]) {
      const out = liveText(txt, nums), n = (out.match(/class="n-up"/g) || []).length;
      if (/n-up">\d+<\/b>(?:<\/b>)?\s*(ตัว|ใบ|cards?|HP|Health|Armor|Crowns|Coins?|Mana)/.test(out)) missing.push(`${id} ${lang}: wrong number in "${out}"`);
      if (n !== nums.length) missing.push(`${id} ${lang}: ${n}/${nums.length} "${txt}"`);
    }
    setLangRaw('en');
  }
  assert.deepEqual(missing, []);
});

test('hand buff: +2/+3 on the minions in hand arrives on the board, spells are untouched', () => {
  const buff = (e, extra = {}) => ({ ...CARDS, t_buff: { name: 'Buff', type: 'spell', cost: 0, text: '', effect: { kind: 'buffHand', ...e }, ...extra } });
  const g = game(buff({ atk: 2, hp: 3 })); give(g, 0, 't_buff'); const a = give(g, 0, 'sw_peco'), b = give(g, 0, 'mg_light_b'), c = give(g, 0, 'neu_ktullanux');
  E.playCard(g, 0, 0, null);
  assert.deepEqual([a.atkBuff, a.hpBuff, b.atkBuff, c.atkBuff], [2, 3, undefined, 2]);
  assert.deepEqual(g.events.find((e) => e.type === 'handbuff'), { type: 'handbuff', side: 0, n: 2, atk: 2, hp: 3, uids: [a.uid, c.uid] });
  E.playCard(g, 0, 0, null); const m = g.players[0].board[0], d = CARDS.sw_peco;
  assert.deepEqual([m.atk, m.hp, m.maxHp], [d.atk + 2, d.hp + 3, d.hp + 3]);
  const g2 = game(buff({ atk: 1, hp: 1, n: 1 })); give(g2, 0, 't_buff'); for (let i = 0; i < 4; i++) give(g2, 0, 'sw_peco'); E.playCard(g2, 0, 0, null);
  assert.equal(g2.players[0].hand.filter((x) => x.atkBuff).length, 1, 'n: 1 buffs one random card');
  const g3 = game(buff({ atk: 1, hp: 0, type: 'weapon' })), wid = Object.keys(CARDS).find((k) => CARDS[k].type === 'weapon' && !CARDS[k].token); give(g3, 0, 't_buff'); give(g3, 0, wid); E.playCard(g3, 0, 0, null); E.playCard(g3, 0, 0, null);
  assert.equal(g3.players[0].weapon.atk, CARDS[wid].atk + 1);
});

test('hand buff: the enemy event does not say which cards', () => {
  const g = game({ ...CARDS, t_buff: { name: 'Buff', type: 'spell', cost: 0, text: '', effect: { kind: 'buffHand', atk: 1, hp: 1 } } }); g.active = 1; give(g, 1, 't_buff'); give(g, 1, 'sw_peco');
  E.playCard(g, 1, 0, null); const e = g.events.find((x) => x.type === 'handbuff'); assert.deepEqual([e.n, e.uids], [1, []]);
});

// ---------- line breaks: runs over every card and Hero Power, so a new card is checked by itself ----------
const thaiTexts = () => { setLangRaw('th'); const t = [...Object.entries(CARDS).map(([k, d]) => [k, d.textTH || thCardText(d.text || '')]), ...Object.entries(HEROES).flatMap(([k, h]) => [h.power, h.phase2Power, h.domainPower].filter(Boolean).map((p) => [k, p.textTH || thCardText(p.text || '')])), ...Object.entries(TH_KEYWORDS || {}).map(([k, v]) => [k, v.join(' ')])]; setLangRaw('en'); return t; };
test('line breaks: no Thai word is cut in half, and the text itself is unchanged', () => {
  const bad = [];
  for (const [id, t] of thaiTexts()) {
    for (const run of t.match(/[\u0E00-\u0E7F]+/g) || []) { const w = thaiWords(run); if (w.join('') !== run) bad.push(`${id}: text changed`); if (w.some((x, i) => i && brokenPiece(x))) bad.push(`${id}: ${w.join('|')}`); }
    if (keepWords(t).replace(/<\/?(nobr|wbr)>/g, '').replace(/\u00a0/g, ' ') !== t.replace(/\u00a0/g, ' ')) bad.push(`${id}: html changed`);
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(thaiWords('ใส่มินเนี่ยนศัตรูทุกตัว'), ['ใส่', 'มินเนี่ยน', 'ศัตรู', 'ทุกตัว']);
  assert.equal(keepWords('Give +2/+1, fire 1-dmg'), 'Give <nobr>+2/+1,</nobr> fire <nobr>1-dmg</nobr>');
});
test('card text: the Thai text has no half-translated English and no broken tags', () => {
  const names = new Set([...Object.values(CARDS), ...Object.values(HEROES)].flatMap((d) => `${d.name} ${(d.power && d.power.name) || ''}`.split(/[^A-Za-z']+/)));
  const ok = /^(Crowns|Coins?|RO|HP|Overlord|VIT|ATK|Mado|Boss|Lv|by)$/i, bad = [];
  for (const [id, t] of thaiTexts()) {
    const left = (t.replace(/\([^)]*\)/g, ' ').replace(/<[^>]+>|&[a-z]+;/g, ' ').match(/[A-Za-z']{2,}/g) || []).filter((w) => !ok.test(w) && !names.has(w));
    if (left.length || (t.match(/<b>/g) || []).length !== (t.match(/<\/b>/g) || []).length) bad.push(`${id}: ${t}`);
  }
  assert.deepEqual(bad, []);
});

// ---------- cards print keyword names only; the definition lives in classic/keywords.js ----------
test('card text: no explanation or flavor line behind a keyword', () => {
  const bad = Object.entries(CARDS).filter(([, d]) => [d.text, d.textTH].some((t) => /<i>|<\/b>\s*\((?!\d)/.test(t || ''))).map(([k, d]) => `${k}: ${d.text}`);
  assert.deepEqual(bad, []);
});
test('keywords: every one has an EN and TH definition, and the Thai card uses the same name as its definition', () => {
  const bad = [];
  for (const [id, d] of Object.entries(CARDS)) {
    for (const k of cardKeywords(d)) for (const th of [false, true]) { const p = kwOf(k, th); if (!p || !p[1]) bad.push(`${id}: ${k} has no ${th ? 'TH' : 'EN'} definition`); }
    const raw = String(d.text || '').replace(/<[^>]+>/g, ' '), th = (setLangRaw('th'), d.textTH || thCardText(d.text || '')).replace(/<[^>]+>/g, '');
    for (const [w, k] of TEXT_KW) if (k !== 'quest' && new RegExp(`\\b${w}\\b`).test(raw) && !th.toLowerCase().includes(kwOf(k, true)[0].replace(/ \(.*/, '').replace(/s$/, '').toLowerCase())) bad.push(`${id}: ${w} -> ${th}`);
  }
  setLangRaw('en'); assert.deepEqual(bad, []);
});
