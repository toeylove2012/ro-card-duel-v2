import test from 'node:test';
import assert from 'node:assert/strict';
import { createGovernor, LOWEST } from '../../../apps/web-client/src/classic/fx/governor.js';
const run = (g, n, ms) => { let q; for (let i = 0; i < n; i++) q = g.frame(typeof ms === 'function' ? ms(i) : ms); return q; };
test('effects quality: single hitches on a smooth phone never lower it', () => assert.equal(run(createGovernor(), 3000, (i) => (i % 60 === 0 ? 134 : i % 9 === 0 ? 33 : 16.7)), 1));
test('effects quality: a slow device goes down, not under the floor, and comes back within ten seconds of smooth play', () => { const g = createGovernor(); assert.equal(run(g, 600, 33), LOWEST); assert.equal(run(g, 600, 16.7), 1); assert.equal(run(createGovernor(), 600, 70), LOWEST); });
