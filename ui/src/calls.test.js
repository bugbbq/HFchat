import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forMe, asWritten, check, readable, activity, addressed, alike, baseCall, piece, turns, whose, callingCq, latestOnly } from './calls.js';
const who = (text, opts) => { const w = whose(text, { mine: 'N0CALL', ...opts }); return [w.call, w.me, w.guess]; };

test('callsign shapes', () => {
  for (const c of ['W4XAB', 'K1A', 'VE3ABC', '2E0ABC', '9A1AA', 'S57ABC', 'A71AB', 'LZ100LZ', 'G4XYZ']) assert.equal(baseCall(c.toLowerCase()), c);
  assert.equal(baseCall('W4XAB/P'), 'W4XAB'); assert.equal(baseCall('VE3/W4XAB/M'), 'W4XAB');
  for (const c of ['599', '5NN', 'HELLO', '73', '40M', 'QTH', '', null, 'W4X8B8']) assert.equal(baseCall(c), null, String(c));
});
test('clear senders', () => {
  assert.deepEqual(who('CQ CQ de W4XAB'), ['W4XAB', false, null]);
  assert.deepEqual(who('CQ CQ CQ de W4XAB W4XAB W4XAB pse k'), ['W4XAB', false, null]);
  assert.deepEqual(who('N0CALL DE K7XDE/P GOOD EVENING. N0CALL DE K7XDE/P K'), ['K7XDE', false, null]);
  assert.deepEqual(who('K1ABC de W4XAB name is Ruth. K1ABC de W4XAB kn'), ['W4XAB', false, null]);
});
test('your own signal goes in the chat you were writing to, and your CQ in none', () => {
  assert.deepEqual(who('W4XAB de N0CALL hello Ruth W4XAB de N0CALL k'), ['W4XAB', true, null]);
  assert.deepEqual(who('CQ CQ de N0CALL N0CALL k'), [null, true, null]);
});
test('unclear text is only a suggestion', () => {
  assert.deepEqual(who('name is Bob Bob btu'), [null, false, null]);
  assert.deepEqual(who('rst 599 W4XAB is it raining'), [null, false, 'W4XAB']);
  assert.deepEqual(who('de W4XAB hello de W4XAC'), [null, false, 'W4XAB']);
  assert.deepEqual(who('la casa de mi hermano'), [null, false, null]);
});
test('misprints do not open a second chat', () => {
  assert.deepEqual(who('CQ de W4XAC k', { known: ['W4XAB'] }), [null, false, 'W4XAB']);
  assert.deepEqual(who('de W4XAB hello de W4XAC k', { known: ['W4XAB'] }), ['W4XAB', false, null]);
  assert.deepEqual(who('de W4XAB x de W4XAB y de W4XAC k'), ['W4XAB', false, null]);
  assert.deepEqual(who('CQ de W4XAC W4XAC k CQ de W4XAC k', { known: ['W4XAB', 'W4XAC'] }), ['W4XAC', false, null]);
});
test('a call still arriving is not trusted yet', () => {
  assert.deepEqual(who('CQ CQ de W4XA', { final: false }), [null, false, 'W4XA']);
  assert.deepEqual(who('CQ CQ de W4XAB ', { final: false }), ['W4XAB', false, null]);
});
test('two stations in one stretch of text are separated', () => {
  assert.deepEqual(turns('K1ABC de W4XAB how copy? K1ABC de W4XAB k W4XAB de K1ABC solid copy W4XAB de K1ABC k'),
    ['K1ABC de W4XAB how copy? K1ABC de W4XAB k', 'W4XAB de K1ABC solid copy W4XAB de K1ABC k']);
  assert.deepEqual(turns('CQ CQ de W4XAB k CQ CQ de K1ABC k'), ['CQ CQ de W4XAB k', 'CQ CQ de K1ABC k']);
  assert.deepEqual(turns('de W4XAB hi de W4XA8 k'), ['de W4XAB hi de W4XA8 k']);
  assert.deepEqual(turns('no calls here'), ['no calls here']);
});
test('calls without DE, as JTTY sends them', () => {
  for (const t of ['CQ W4XAB CQ', 'TU W4XAB CQ', 'CQ CQ W4XAB', 'CQ TEST CQ W4XAB CQ']) assert.deepEqual(who(t), ['W4XAB', false, null], t);
  assert.deepEqual(who('W4XAB 599 001')[0], null); assert.deepEqual(who('W4XAB TU')[0], null);
  assert.equal(whose('CQ W4XAB', { final: false }).call, null);
  assert.deepEqual(who('CQ W4XAB DE K7XDE k'), ['K7XDE', false, null]);
});
test('label shows whoever signed last', () => {
  assert.equal(activity('CQ de W4XAB k  W4XAB de K7XDE hello').call, 'K7XDE'); assert.equal(activity('CQ de W4X').call, null); assert.equal(activity('hi').call, null);
});
test('a callsign cut short stays with the station you are working', () => {
  const on = { mine: 'AI4ZD', known: ['KD0WGB', 'KD0W'], partner: 'KD0WGB', talking: true };                        // from a real contact
  assert.deepEqual(who('v6.10.0.290\n  Antenna  : COMET CHA250-HD\nMy QSL is OK via QRZ OR DIRECT\n\nBTU AI4ZD de KD0W', on), ['KD0WGB', false, null]);
  for (const c of ['KD0WG', 'D0WGB', 'KD0WGA', 'KD0WB', 'KD0WGBE']) assert.equal(who(`AI4ZD de ${c}`, on)[0], 'KD0WGB', c);
  assert.equal(who('AI4ZD de KD0WGB KD0WGB k', { ...on, partner: 'KD0W' })[0], 'KD0WGB');
  assert.deepEqual(who('Radio : KENWOOD TS-990S 30 WATTS, aSo', on), ['KD0WGB', false, null]);
  assert.deepEqual(who('AI4ZD de KD0', on), ['KD0WGB', false, null]);
  assert.deepEqual(who('CQ de KD0W de KD0WGB k'), ['KD0WGB', false, null]);
  assert.deepEqual(turns('AI4ZD de KD0W hello AI4ZD de KD0WGB k'), ['AI4ZD de KD0W hello AI4ZD de KD0WGB k']);
});
test('another station on the frequency is still another station', () => {
  const on = { mine: 'AI4ZD', known: ['KD0WGB'], partner: 'KD0WGB', talking: true };
  assert.deepEqual(who('AI4ZD de W4XAB', on), ['W4XAB', false, null]);
  assert.deepEqual(who('CQ CQ de KD0W KD0W CQ de KD0W pse k', on), ['KD0W', false, null]);
  assert.deepEqual(who('599 W4XAB name is Bob', on), [null, false, 'W4XAB']);
  assert.deepEqual(who('name is Bob', { ...on, talking: false }), [null, false, null]);
  assert.deepEqual(who('CQ de KD0W', { known: ['KD0WGB'] }), [null, false, 'KD0WGB']);
  assert.ok(piece('KD0W', 'KD0WGB') && !piece('KD0WGB', 'KD0W') && !alike('W4XAB', 'K1ABC'));
});
test('a long message with your callsign misread stays in the chat', () => {       // from a real contact, where it was lost
  const on = { mine: 'AI4ZD', known: ['N0TU'], partner: 'N0TU', talking: true }, text = "Aps O f hiN0y.e\nolhK'r f/e. I drif ed away f{m PSK becaus eicro a-eet ancronoWe  trr Olivia 8/250 if you waPg Move up a li tle xom wrere we ar\nov ew\nbtu Am4ZD de\n0TU k";
  assert.deepEqual(who(text, on), ['N0TU', false, null]); assert.equal(who('btu AM4ZD de', on)[0], 'N0TU');
  assert.equal(who('I worked W1ABC in the contest yesterday and he was very loud here all evening long', on)[0], 'N0TU');
  assert.equal(who('CQ W1ABC W1ABC the net starts here in five minutes, all stations are welcome to join us', on)[0] === 'N0TU', false);
});
test('what a signal is doing', () => {
  const a = t => Object.values(activity(t + ' ', 'K1ABC')).join(' ');
  assert.equal(a('CQ CQ de KD0WGB KD0WGB pse k'), 'cq KD0WGB '); assert.equal(a('CQ POTA CQ POTA de W4XAB k'), 'cq W4XAB '); assert.equal(a('CQ W4XAB CQ'), 'cq W4XAB ');
  assert.equal(a('K1ABC K1ABC de W4XAB W4XAB k'), 'you W4XAB '); assert.equal(a('W4XAB de N0CALL hello k'), 'talk N0CALL W4XAB'); assert.equal(a('CQ CQ de W4XAB k W4XAB de N0CALL hi'), 'talk N0CALL W4XAB');
  assert.equal(a('W4XAB de K1ABC hi'), 'me K1ABC W4XAB'); assert.equal(a('de W4XAB hi N0CALL'), 'talk W4XAB '); assert.equal(a('just some words'), 'unknown  '); assert.equal(addressed('W4XAB W4XAB de N0CALL hi'), 'W4XAB');
});
test('codes that are no letter are not shown', () => assert.equal(readable('aybe \ufffd\ufffdcan c\n WB7\u0010nK Gr\u00fc\u00dfe'), 'aybe can c\n WB7nK Gr\u00fc\u00dfe'));

test('FSQ: who sent it and who it is for', () => {
  assert.equal(check('123456789'), 'f4');                                                              // the usual test of this check code
  const w = whose(`w4xab:${check('w4xab')}k1abc Hello there`, { mine: 'K1ABC' }); assert.equal(w.call, 'W4XAB'); assert.equal(w.me, false);
  assert.equal(whose(`e aw4xab:${check('w4xab')}allcall Hi all`, {}).call, 'W4XAB'); assert.equal(whose('w4xab:zz Hello', {}).me, false);
  assert.deepEqual(activity(`w4xab:${check('w4xab')}cqcqcq  `), { kind: 'cq', call: 'W4XAB', other: null }); assert.equal(activity(`w4xab:${check('w4xab')}k1abc hi `, 'K1ABC').kind, 'you');
  assert.equal(addressed(`w4xab:${check('w4xab')}n0call hi`), 'N0CALL'); const mine = whose(`k1abc:${check('k1abc')}w4xab hi there`, { mine: 'K1ABC' }); assert.equal(mine.me, true); assert.equal(mine.call, 'W4XAB');
  whose(`W9XYZ:${check('W9XYZ')}k1abc Hello`, {}); assert.equal(asWritten('W9XYZ'), 'W9XYZ'); assert.equal(asWritten('N0CALL'), 'n0call');
});
test('only messages for the operator count as conversation', () => {
  for (const text of ['CQ CQ de W4XAB W4XAB pse k', 'CQ W4XAB CQ', 'K7XDE de W4XAB good morning']) for (const talking of [false, true]) assert.equal(forMe(text, 'N0CALL', talking), false, text);
  for (const text of ['N0CALL de W4XAB hello', 'W4XAB N0CALL are you there', 'thanks n0call 73']) assert.equal(forMe(text, 'N0CALL', false), true, text);
  assert.equal(forMe('nice weather here de W4XAB', 'N0CALL', true), true); assert.equal(forMe('nice weather here de W4XAB', 'N0CALL', false), false);
  assert.equal(forMe('CQ CQ de W4XAB', null, false), false);
});
test('a CQ is told from a message that mentions one', () => {
  for (const t of ['CQ CQ de KD0WGB KD0WGB\nCQ CQ de KD0WGB KD0WGB\nPSE K', 'CQ', 'CQ POTA CQ POTA de W4XAB', 'e tCQ CQ de W4XAB', 'x CQ de W4XAB', 'TU W4XAB CQ', 'cq W4XAB CQ']) assert.ok(callingCq(t, 'KN4XYZ'), t);
  for (const t of ['KN4XYZ de KD0WGB, thanks for answering my CQ CQ', 'I heard your CQ. 73 de KD0WGB', 'Good evening', 'My CQs went unanswered', '']) assert.ok(!callingCq(t, 'KN4XYZ'), t);
});
test('a station that comes back is listed once', () => {
  const s = (id, call, on, last) => ({ id, call, on, last }), ids = l => latestOnly(l).map(x => x.id);
  assert.deepEqual(ids([s(1, 'KD0WGB', false, 10), s(2, 'KD0WGB', false, 60), s(3, 'KD0WGB', false, 90)]), [3]);
  assert.deepEqual(ids([s(1, 'KD0WGB', false, 10), s(2, 'KD0WGB', true, 9), s(3, 'W4XAB', false, 1)]), [2, 3]);
  assert.deepEqual(ids([s(1, null, false, 1), s(2, null, false, 2)]), [1, 2]); assert.deepEqual(ids([s(1, 'KD0WGB', false, 5), s(2, 'KD0WGB', false, 5)]), [2]);
  assert.deepEqual(ids([s(1, 'KD0WGB', true, 5), s(2, 'KD0WGB', true, 5)]), [1, 2]);
});
