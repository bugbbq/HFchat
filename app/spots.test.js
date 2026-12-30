import assert from 'node:assert/strict';
import test from 'node:test';
import { ASKS, KEEP, NAMES, WAIT, choose, read, spotter } from './spots.js';

const T = Date.parse('2026-12-30T22:00:00Z'), row = (call, mode, ago = 60) => `<receptionReport receiverCallsign="W2XYZ" senderCallsign="${call}" senderLocator="EM73ab12" frequency="14070900" flowStartSeconds="${T / 1000 - ago}" mode="${mode}" senderDXCC="Trinidad &amp; Tobago" />`;
const xml = (...rows) => `<?xml version="1.0"?>\n<receptionReports >\n<lastSequenceNumber value="1"/>${rows.join('\n')}</receptionReports>`, name = url => new URL(url).searchParams.get('mode');
test('reads the reports', () => {
  assert.deepEqual(read(xml(row('w4xab', 'PSK31')), T), [{ call: 'W4XAB', freq: 14070900, t: T - 60000, mode: 'PSK31', grid: 'EM73AB', land: 'Trinidad & Tobago' }]);
  assert.deepEqual(read(xml(), T), []); assert.equal(read('{"reason":"Too many requests"}', T), null); assert.equal(read('', T), null);
  assert.equal(read(xml(row('W4XAB', 'PSK31', 901), row('<b>', 'PSK31'), row('W4XAB', '')), T).length, 0, 'old or odd ones are left out'); assert.equal(read(xml(row('W4XAB', 'PSK31', -90)), T)[0].t, T, 'never in the future');
});
/** Plays some hours of refreshes; returns the longest wait for each mode, in minutes. */
const play = (hours, want = []) => { const asked = {}, gap = {}; for (let t = 0; t < hours * 3600000; t += WAIT) for (const n of choose(asked, t, want)) { gap[n] = Math.max(gap[n] ?? 0, (t - (asked[n] ?? 0)) / 60000); asked[n] = t; } return gap; };
test('busy modes come round most often, and none is forgotten', () => {
  assert.deepEqual(choose({}, T), ['PSK31', 'JTTY', 'RTTY']); const g = play(12);
  assert.ok(g.PSK31 < 11, `PSK31 ${g.PSK31}`); assert.ok(g.JTTY < 21 && g.RTTY < 21, `${g.JTTY} ${g.RTTY}`); assert.ok(g['OLIVIA 8/250'] < 31, `${g['OLIVIA 8/250']}`); assert.ok(NAMES.every(n => n in g));
});
test('a mode the operator looks for goes first', () => { assert.deepEqual(choose({}, T, ['THOR22', 'THOR11']).slice(0, 2), ['THOR22', 'THOR11']); const asked = Object.fromEntries(NAMES.map(n => [n, T])); assert.deepEqual(choose(asked, T + WAIT, ['THOR22']).slice(0, 2), ['THOR22', 'PSK31']); assert.ok(play(3, ['THOR22']).THOR22 < 11); });
test('three questions in five minutes, however often it is told to refresh', async () => {
  let now = T, n = 0; const get = async url => { n++; return { ok: true, text: async () => xml(...(name(url) === 'PSK31' ? [row('W4XAB', 'PSK31')] : [])) }; }, spots = spotter(get, { clock: () => now, gap: 0 });
  assert.equal((await spots(false)).reports.length, 0); assert.equal(n, 0, 'not before it is told to');
  const [a, b] = await Promise.all([spots(true), spots(true)]); assert.equal(n, ASKS); assert.deepEqual(a, b); assert.equal(a.reports.length, 1); assert.equal(a.at, T); assert.equal(a.next, T + WAIT); assert.deepEqual(Object.keys(a.asked), ['PSK31', 'JTTY', 'RTTY']);
  now += WAIT - 1; await spots(true); assert.equal(n, ASKS); now += 1; await spots(true); assert.equal(n, 2 * ASKS);
  now += KEEP; assert.equal((await spots(false)).reports.length, 0, 'spots are dropped after a quarter of an hour');
});
test('starting HFchat again asks nothing too soon', async () => {
  let n = 0; const get = async () => { n++; return { ok: true, text: async () => xml() }; }, one = spotter(async url => ({ ok: true, text: async () => xml(row('W4XAB', name(url))) }), { clock: () => T, gap: 0 }), saved = JSON.parse(JSON.stringify(await one(true)));
  let now = T + 60000; const two = spotter(get, { clock: () => now, gap: 0 }), s = await two(true, [], saved); assert.equal(n, 0); assert.equal(s.reports.length, 3); assert.equal(s.at, T); now = T + WAIT; assert.ok('OLIVIA' in (await two(true)).asked); assert.equal(n, ASKS);
  const odd = spotter(get, { clock: () => T, gap: 0 }); n = 0; await odd(true, [], { next: T + 1e9, reports: 'x' }); assert.equal(n, ASKS, 'a damaged file is ignored');
});
test('keeps what it has when PSK Reporter cannot be reached, and waits as long as it is told to', async () => {
  let now = T, how = 'ok', n = 0, retry = null; const get = async url => { n++; if (how === 'offline') throw new Error('no net'); return { ok: how === 'ok', headers: new Headers(retry ? { 'retry-after': retry } : {}), text: async () => xml(row('W4XAB', name(url))) }; }, spots = spotter(get, { clock: () => now, gap: 0 });
  await spots(true); now += WAIT; how = 'offline'; n = 0; let s = await spots(true); assert.equal(s.problem, 'offline'); assert.equal(n, 1); assert.equal(s.reports.length, 3); assert.equal(s.at, T); assert.equal(s.next, now + 60000);
  now += 60000; how = 'busy'; retry = '300'; s = await spots(true); assert.equal(s.problem, 'busy'); assert.equal(s.next, now + 305000); now += 305000; retry = null; s = await spots(true); assert.equal(s.next, now + 900000); n = 0; now += 899999; await spots(true); assert.equal(n, 0);
  now += 1; how = 'ok'; s = await spots(true); assert.equal(s.problem, ''); assert.equal(s.at, now);
});
