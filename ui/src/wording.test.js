import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cq, frame } from './wording.js';
test('adds both callsigns, once', () => {
  assert.equal(frame(' Hi  there ', 'W4XAB', 'K1ABC', 'PSK31'), 'W4XAB de K1ABC Hi there k'); assert.equal(frame('Anyone on?', null, 'K1ABC', 'PSK31'), 'Anyone on? de K1ABC k');
  assert.equal(frame('73 de k1abc', 'W4XAB', 'K1ABC', 'PSK31'), '73 de k1abc'); assert.equal(frame('  ', 'W4XAB', 'K1ABC', 'PSK31'), '');
  for (const m of ['PSK31', 'JTTY']) assert.equal(frame(cq('K1ABC', m), null, 'K1ABC', m), cq('K1ABC', m));
});
test('JTTY has its own style', () => { assert.equal(cq('K1ABC', 'JTTY'), 'CQ K1ABC CQ'); assert.equal(frame('caf\u00e9 \u201cok\u201d a@b ~', 'W4XAB', 'K1ABC', 'JTTY'), 'W4XAB DE K1ABC CAFE "OK" A#B #'); });
