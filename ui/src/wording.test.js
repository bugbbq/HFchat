import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compose, cq } from './wording.js';
const frame = (typed, to, mine, mode) => compose(typed, { to, mine, mode }).text;
test('adds both callsigns, once', () => {
  assert.equal(frame(' Hi  there ', 'W4XAB', 'K1ABC', 'PSK31'), 'W4XAB de K1ABC Hi there k'); assert.equal(frame('Anyone on?', null, 'K1ABC', 'PSK31'), 'Anyone on? de K1ABC k');
  assert.equal(frame('73 de k1abc', 'W4XAB', 'K1ABC', 'PSK31'), '73 de k1abc'); assert.equal(frame('  ', 'W4XAB', 'K1ABC', 'PSK31'), '');
  for (const m of ['PSK31', 'JTTY']) assert.equal(frame(cq('K1ABC', m), null, 'K1ABC', m), cq('K1ABC', m));
});
test('no "k" after a message that already ends itself', () => { for (const end of ['73 sk', 'btu K', 'bye SK', 'over kn']) assert.equal(frame(end, 'W4XAB', 'K1ABC', 'PSK31'), `W4XAB de K1ABC ${end}`); assert.equal(frame('it is dark', 'W4XAB', 'K1ABC', 'PSK31'), 'W4XAB de K1ABC it is dark k'); });
test('JTTY has its own style', () => { assert.equal(cq('K1ABC', 'JTTY'), 'CQ K1ABC CQ'); assert.equal(frame('caf\u00e9 \u201cok\u201d a@b ~', 'W4XAB', 'K1ABC', 'JTTY'), 'W4XAB DE K1ABC CAFE "OK" A#B #'); });
test('every letter sent is traced to the one typed', () => {
  const typed = '  Hi\u2026  \u00e9t\u00e9\n\ud83d\ude00 ok ', { text, at } = compose(typed, { to: 'W4XAB', mine: 'K1ABC', mode: 'PSK31' });
  assert.equal(text, 'W4XAB de K1ABC Hi... ete ? ok k'); assert.equal(at.length, text.length);
  assert.deepEqual(at.slice(0, 15), Array(15).fill(-1)); assert.equal(typed[at[15]], 'H'); assert.equal(typed[at[text.indexOf('ok')]], 'o'); assert.deepEqual(at.slice(-2), [Infinity, Infinity]);
  assert.ok(at.every((v, i) => !i || v >= at[i - 1]));
});
