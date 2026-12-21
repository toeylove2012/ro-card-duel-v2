import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../../shared-data/src/index.js';

// the card frame fits 4 lines of rules text: keep every card (EN and TH) at <= 100 visible characters
const visible = (t) => String(t || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const LIMIT = 100;

test('card text: every card fits 4 lines (EN + TH <= 100 visible chars)', () => {
  const long = [];
  for (const [id, c] of Object.entries(CARDS)) {
    if (visible(c.text).length > LIMIT) long.push(`${id} EN ${visible(c.text).length}`);
    if (c.textTH && visible(c.textTH).length > LIMIT) long.push(`${id} TH ${visible(c.textTH).length}`);
  }
  assert.deepEqual(long, []);
});

test('card text: shortened Returner cards still point at their generated card', () => {
  for (const [id, tok] of [['rz_satella', 'rz_tok_rbd'], ['rz_reinhard', 'rz_wpn_reid'], ['rz_felt', 'rz_tok_insignia']]) {
    assert.equal(CARDS[id].relatedCard, tok, id); assert.ok(CARDS[tok], tok);
  }
});
