import assert from 'node:assert/strict';
import test from 'node:test';
import { goesToRadio, morse, render, WAKE } from './jingle.js';

const out = (deviceId, label, groupId) => ({ kind: 'audiooutput', deviceId, label, groupId });
test('the rhythm is CQ in Morse', () => assert.deepEqual(morse(['-.-.', '--.-']), [[0, 3], [4, 1], [6, 3], [10, 1], [14, 3], [18, 3], [22, 1], [24, 3]]));
test('it is short and never too loud', () => { const x = render(48000), top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(x.length < 3 * 48000); assert.ok(x.subarray(0, WAKE * 48000).every(v => Math.abs(v) < .001)); assert.ok(top > .3 && top < .7); });
test('it never plays where the radio listens', () => {
  const pc = out('a', 'Speakers (Realtek)', 'g1'), radio = out('b', 'Speakers (USB Audio CODEC)', 'g2');
  assert.equal(goesToRadio([out('default', 'Default - Speakers (Realtek)', 'g1'), pc, radio], 'b', radio.label), false);
  assert.equal(goesToRadio([out('default', 'Default - Speakers (USB Audio CODEC)', 'g2'), pc, radio], 'b', radio.label), true);
  assert.equal(goesToRadio([out('default', 'Default - Speakers (USB Audio CODEC)', ''), pc, radio], '', ''), true);       // radio not chosen yet
  assert.equal(goesToRadio([out('default', 'Default - Digirig', ''), pc, out('c', 'Digirig', '')], 'c', 'Digirig'), true);
  assert.equal(goesToRadio([out('c', 'Digirig', '')], 'c', 'Digirig'), true);
});
