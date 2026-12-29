import assert from 'node:assert/strict';
import test from 'node:test';
import { gridAt, isDay } from './sun.js';

test('grid squares', () => { assert.deepEqual(gridAt('EM73'), [33.5, -85]); assert.deepEqual(gridAt('jo22ab'), [52.5, 5]); assert.equal(gridAt(''), null); assert.equal(gridAt('ZZ99'), null); });
test('day and night by the sun', () => {
  const at = (g, t) => isDay(g, new Date(t));                       // Atlanta: up about 12:40 to 22:37 UTC at the end of December
  assert.deepEqual(['12:20', '13:00', '22:20', '23:00'].map(x => at('EM73', `2026-12-29T${x}:00Z`)), [false, true, true, false]);
  assert.deepEqual(['03:05', '03:45', '19:45', '20:25'].map(x => at('JO22', `2026-06-21T${x}:00Z`)), [false, true, true, false]);   // near Amsterdam
  assert.equal(at('KP80', '2026-12-29T09:00:00Z'), true); assert.equal(at('KQ50', '2026-06-21T23:00:00Z'), true);                   // midnight sun
});
