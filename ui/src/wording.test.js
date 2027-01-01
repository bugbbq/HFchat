import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check } from './calls.js';
import { compose, cq, frame as around } from './wording.js';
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
test('what is shown around the message box is what goes out', () => {
  for (const mode of ['PSK31', 'JTTY']) for (const to of ['W4XAB', null]) for (const typed of ['hello', 'bye sk', 'CQ de N0CALL k', '  two  words ']) {
    const o = { to, mine: 'N0CALL', mode }, f = around(typed, o), { text } = compose(typed, o);
    assert.equal(f.before.length + f.body + f.after.length, text.length); assert.ok(text.startsWith(f.before) && text.endsWith(f.after));
  }
  assert.deepEqual(around('', { to: 'W4XAB', mine: 'N0CALL', mode: 'PSK31' }), { before: 'W4XAB de N0CALL ', after: '', body: 1 });
});
test('RTTY has capitals and few signs', () => { assert.equal(cq('K1ABC', 'RTTY 45'), 'CQ CQ CQ DE K1ABC K1ABC K1ABC K'); assert.equal(frame('Hi Ruth, a=b @ 5% \u2026 ok', 'W4XAB', 'K1ABC', 'RTTY 45'), 'W4XAB DE K1ABC HI RUTH, A-B ? 5? ... OK K'); });
test('FSQ is addressed the way FSQCALL reads it', () => {
  assert.equal(frame('Hello', 'W4XAB', 'K1ABC', 'FSQ 4.5'), `k1abc:${check('k1abc')}w4xab Hello`); assert.equal(frame('Hello', null, 'K1ABC', 'FSQ 3'), `k1abc:${check('k1abc')}allcall Hello`); assert.match(cq('K1ABC', 'FSQ 3'), /^k1abc:[0-9a-f]{2}cqcqcq$/);
  assert.equal(frame(cq('K1ABC', 'FSQ 3'), null, 'K1ABC', 'FSQ 3'), cq('K1ABC', 'FSQ 3'));
});
test('"btu" in place of "k"', () => {
  const o = { to: 'W4XAB', mine: 'K1ABC', tail: 'btu' }, t = (x, mode = 'PSK31') => compose(x, { ...o, mode }).text;
  assert.equal(t('hello'), 'W4XAB de K1ABC hello btu'); assert.equal(t('hello', 'RTTY 45'), 'W4XAB DE K1ABC HELLO BTU'); assert.equal(t('hello', 'JTTY'), 'W4XAB DE K1ABC HELLO');
  for (const end of ['73 sk', 'over k', 'back btu', 'btu Zach']) assert.equal(t(end), `W4XAB de K1ABC ${end}`);
  assert.equal(around('hello', { ...o, mode: 'PSK31' }).after, ' btu');
});
test('the ending the operator chose', async () => {
  const { ending } = await import('./wording.js'), known = { CALL: 'W4XAB', MYCALL: 'K1ABC', NAME: 'Ruth' }, both = '<CALL> de <MYCALL> k', out = (tail, mode = 'PSK31') => compose('Hi', { to: 'W4XAB', mine: 'K1ABC', mode, tail }).text;
  assert.equal(out(ending(both, known)), 'W4XAB de K1ABC Hi W4XAB de K1ABC k'); assert.equal(out(ending(both, known), 'RTTY 45'), 'W4XAB DE K1ABC HI W4XAB DE K1ABC K'); assert.equal(out(''), 'W4XAB de K1ABC Hi'); assert.equal(out(ending(both, known), 'JTTY'), 'W4XAB DE K1ABC HI');
  assert.equal(ending('<NAME>, back to you. <CALL> de <MYCALL> kn', known), 'Ruth, back to you. W4XAB de K1ABC kn'); assert.equal(ending('<NAME>, back to you. <CALL> de <MYCALL> kn', { ...known, NAME: undefined }), 'back to you. W4XAB de K1ABC kn');
  assert.equal(ending(both, { MYCALL: 'K1ABC' }), 'k');
});
