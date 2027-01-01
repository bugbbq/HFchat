import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onShow, useScale } from './decibels.js';
import { report } from './report.js';

test('PSK reads higher in fldigi, and Olivia the same', () => {
  assert.deepEqual([-20, -12, -3, 0, 12, 30].map(d => onShow(d, 'PSK31')), [3, 11, 19, 21, 29, 29]); assert.equal(onShow(-9, 'Olivia 8/250'), -9); assert.equal(onShow(4, 'RTTY 45'), 4); assert.equal(onShow(null, 'PSK31'), null);
  for (const m of ['PSK31', 'PSK250', 'MT63-1000 L', 'DominoEX 11']) for (let d = -30; d < 35; d++) assert.ok(onShow(d + 1, m) >= onShow(d, m) && Number.isInteger(onShow(d, m)), `${m} at ${d}`);
});
test('the other scale leaves it as measured, and the report goes along', () => {
  const m = { text: 'GOOD EVENING FROM THE COAST', doubt: '', snr: 0, mode: 'PSK31', me: false }; assert.equal(report([m]), '599');
  useScale('2500'); assert.equal(onShow(0, 'PSK31'), 0); assert.equal(report([m]), '569'); useScale('fldigi');
});
