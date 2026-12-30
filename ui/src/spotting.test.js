import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NAMES } from '../../app/spots.js';
import { MODES } from './modes.js';
import { aimAt, modeLabel, modeOf, pickSpots, checked, wanted, spotsFrom, stateOf } from './spotting.js';

const states = JSON.parse(readFileSync(new URL('./states.json', import.meta.url), 'utf8')), T = 1798670000000, r = (call, more = {}) => ({ call, freq: 14070900, t: T - 60000, mode: 'PSK31', grid: '', land: 'United States', ...more });
test('every mode HFchat asks about has a name here', () => { for (const m of NAMES) assert.ok(MODES[modeOf(m)?.mode], m); });
test('mode names', () => {
  assert.deepEqual(['THOR11', 'OLIVIA 8/250', 'BPSK31', 'MFSK16', 'DOMINOEX 11'].map(m => modeOf(m).mode), ['THOR 11', 'Olivia 8/250', 'PSK31', 'MFSK 16', 'DominoEX 11']);
  assert.deepEqual(modeOf('OLIVIA'), { mode: 'Olivia 8/250', sure: false }); assert.deepEqual(modeOf('RTTY'), { mode: 'RTTY 45', sure: false }); assert.equal(modeOf('FT8'), null);
});
test('states from grid squares', () => {
  assert.deepEqual(['EM73TS', 'FN42HN', 'CM98EA', 'EL87RW', 'DN70LA', 'EM95FG', 'FN20XR'].map(g => stateOf(g, states)), ['Georgia', 'Massachusetts', 'California', 'Florida', 'Colorado', 'North Carolina', 'New Jersey']);
  assert.equal(stateOf('EM12', states), 'Texas'); assert.equal(stateOf('EM84', states), '', 'Georgia and both Carolinas'); assert.equal(stateOf('JO22', states), ''); assert.equal(stateOf('IO91WM', states), ''); assert.equal(stateOf('', states), '');
});
test('one spot for each station, from its latest reports', () => {
  const l = spotsFrom([r('W4XAB', { freq: 14070895 }), r('W4XAB', { freq: 14070000 }), r('W4XAB', { freq: 14070903, t: T - 90000 }), r('W4XAB', { freq: 7070900, t: T - 800000, grid: 'EM73TS' }), r('W4XAB', { freq: 14070905 })], { now: T, states });
  assert.equal(l.length, 1); assert.deepEqual([l[0].band, l[0].freq, l[0].place], ['20m', 14070903, 'Georgia']);
  assert.equal(spotsFrom([r('W4XAB', { freq: 14070000 })], { now: T })[0].freq, 14070000);
});
test('the exact size of the mode, if anyone gave it', () => {
  const o = (mode, t) => r('N1XQR', { mode, t: T - t }); assert.deepEqual(spotsFrom([o('OLIVIA', 0), o('OLIVIA 16/500', 120000)], { now: T }).map(modeLabel), ['Olivia 16/500']); assert.deepEqual(spotsFrom([o('OLIVIA', 0)], { now: T }).map(modeLabel), ['Olivia']);
});
test('leaves out the operator, old ones and what HFchat cannot do', () => { assert.deepEqual(spotsFrom([r('K7XDE/P'), r('W4XAB', { mode: 'FT8' }), r('W4XAB', { t: T - 901000 }), r('SWL123456'), r('W4XAB', { freq: 40680000 })], { mine: 'K7XDE', now: T }), []); });
test('filters, counts and order', () => {
  const l = spotsFrom([r('W1AW', { t: T - 1000 }), r('W2AW', { freq: 7070900, t: T - 2000 }), r('W3AW', { mode: 'RTTY', t: T - 3000 }), r('W4AW', { freq: 7070900, t: T - 4000 })], { now: T }), calls = o => pickSpots(l, o).shown.map(s => s.call).join(' ');
  assert.equal(calls({}), 'W1AW W2AW W3AW W4AW'); assert.equal(calls({ flip: true }), 'W4AW W3AW W2AW W1AW'); assert.equal(calls({ sort: 'band' }), 'W2AW W4AW W1AW W3AW'); assert.equal(calls({ sort: 'band', flip: true }), 'W1AW W3AW W2AW W4AW');
  const p = pickSpots(l, { band: '40m', family: 'RTTY' }); assert.deepEqual(p.shown, []); assert.deepEqual(p.bands, { '20m': 1 }); assert.deepEqual(p.families, { PSK: 2 });
});
test('which modes to ask about first, and which have been asked about', () => {
  assert.deepEqual(wanted('THOR', 'PSK31'), ['PSK31', 'THOR22', 'THOR11', 'THOR16']); assert.deepEqual(wanted('', 'MFSK 16'), ['MFSK16']); assert.deepEqual(wanted('', 'MT63 500S'), []);
  assert.deepEqual([...checked({ PSK31: T - 1000, THOR22: T - 1000000, 'OLIVIA 8/250': T - 5000 }, T)], ['PSK', 'Olivia']);
});
test('where to tune', () => {
  const s = { mode: 'PSK31', band: '20m', freq: 14070900 }; assert.deepEqual(aimAt(s, { freq: 14069500, mode: 'PKTUSB' }), { dial: 14069500, hz: 1400 }, 'the radio stays'); assert.deepEqual(aimAt(s, { freq: 7070000, mode: 'PKTUSB' }), { dial: 14070000, hz: 900 }, 'the usual spot');
  assert.deepEqual(aimAt({ ...s, freq: 14075004 }, { freq: null }), { dial: 14073500, hz: 1504 }); assert.equal(aimAt({ mode: 'Olivia 8/1000', band: '20m', freq: 14071900 }, { freq: 14071500, mode: 'PKTUSB' }).dial, 14070400, 'a wide one needs room'); assert.equal(aimAt(s, { freq: 14069500, mode: 'LSB' }).dial, 14070000);
});
