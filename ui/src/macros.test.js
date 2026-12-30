import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STARTERS, expand, list, retail } from './macros.js';
const T = new Date(Date.UTC(2026, 11, 28, 4, 5, 9)), K = { CALL: 'W4XAB', MYCALL: 'K1ABC', RST: '579', MODE: 'PSK31' };
test('fills in what is known and names what is missing', () => {
  assert.deepEqual(expand('<TX><CALL> de <MYCALL> ur <RST> <NAME>, <NAME> in <QTH> <RX>', K, T), { text: 'W4XAB de K1ABC ur 579 <NAME>, <NAME> in <QTH>', missing: ['NAME', 'QTH'], unknown: [] });
  assert.deepEqual(expand('a < b and 3 > 2, <3 <hi>', K, T).unknown, []); assert.equal(list(['a', 'b', 'c']), 'a, b and c');
});
test("fldigi's dates and times, with its own formats", () => { assert.equal(expand('<ZT> <ZD> <ZDT> <ZDT:"%H:%M %d %b %y">', K, T).text, '0405Z 2026-12-28 12/28/26 04:05Z 04:05 28 Dec 26'); });
test('says which variables it does not have', () => { assert.deepEqual(expand('<MODEM:BPSK31> <QSY:14070> <EXEC>', K, T).unknown, ['<MODEM:BPSK31>', '<QSY:14070>', '<EXEC>']); });
test('the ones it comes with use only known variables', () => { for (const m of STARTERS) assert.deepEqual(expand(m.text, {}, T).unknown, [], m.title); });
test('macros follow the chosen ending, and back', () => {
  const b = retail(STARTERS, 'btu'), of = (l, id) => l.find(m => m.id === id).text; assert.match(of(b, 'report'), /How copy\? btu$/); assert.match(of(b, 'cq'), /pse k$/); assert.match(of(b, 'qrz'), / k$/); assert.match(of(b, '73'), / sk$/);
  assert.deepEqual(retail(b, 'k'), STARTERS); assert.equal(retail([{ id: 1, text: 'YOUR TURN K' }], 'btu')[0].text, 'YOUR TURN BTU');
});
