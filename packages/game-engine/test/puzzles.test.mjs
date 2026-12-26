// One-turn puzzles with one right idea each (apps/balance-cli/src/puzzles.mjs): the bot must go on thinking like a person
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES, solve } from '../../../apps/balance-cli/src/puzzles.mjs';
const HARD = ['freeze the big one']; // the enemy's normal bot (it picks its cards by a table) does not see these yet
for (const p of PUZZLES) test(`the bot thinks: ${p.name}`, () => { assert.ok(solve(p, 'look').ok, 'AUTO and the bosses'); if (!HARD.includes(p.name)) assert.ok(solve(p, 'classic').ok, 'the enemy'); });
