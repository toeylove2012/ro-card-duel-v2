import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickBoard, BOARD_KEYS } from '../../../apps/web-client/src/classic/boardPick.js';

test('board: Endless Tower beats Returner, Returner beats the default Prontera board', () => {
  assert.equal(pickBoard({}), 'prontera');
  assert.equal(pickBoard({ returner: true }), 'lugunica');
  assert.equal(pickBoard({ tower: true }), 'endless_tower');
  assert.equal(pickBoard({ tower: true, returner: true }), 'endless_tower');
  assert.equal(pickBoard({ override: 'lugunica' }), 'lugunica');
  assert.equal(pickBoard({ override: 'nope' }), 'prontera');
});

test('board: every board key is in assets-manifest.json and the file exists', () => {
  const m = JSON.parse(readFileSync(new URL('../../shared-data/src/assets-manifest.json', import.meta.url)));
  for (const k of BOARD_KEYS) {
    assert.ok(m.BOARDS[k], k);
    assert.ok(readFileSync(new URL('../../../apps/web-client/public' + m.BOARDS[k], import.meta.url)).length > 10000, m.BOARDS[k]);
  }
});
