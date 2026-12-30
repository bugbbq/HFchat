import assert from 'node:assert/strict';
import { test } from 'node:test';
import { framed, said } from './framing.js';
import { compose, frame } from './wording.js';
test('callsigns in front and signs at the end are not the message', () => {
  for (const [text, message] of [
    ['AI4ZD de N3RTW Hello again! How copy? k', 'Hello again! How copy?'],
    ['AI4ZD AI4ZD de KR4FTN KR4FTN good evening! You are 599. AI4ZD de KR4FTN k', 'good evening! You are 599.'],
    ['AI4ZD de KR4FTN Very cool, 73! AI4ZD de KR4FTN sk', 'Very cool, 73!'],
    ['N4PMH DE AI4ZD FB OM KN', 'FB OM'], ['K7XDE/P de W4XAB hi there', 'hi there'], ['de W4XAB name is Ruth k', 'name is Ruth'],
    ['no callsigns at all here', 'no callsigns at all here'], ['Is that ok', 'Is that ok'], ['I heard N3RTW de way he talks', 'I heard N3RTW de way he talks'],
    ['AI4ZD de N3RTW W4JOD is here too k', 'W4JOD is here too'], ['w4xab:3f k7xde hello there', 'hello there'], ['AI4ZD de N3RTW N3RTX one letter off k', 'one letter off'],
  ]) assert.equal(said(text), message, text);
});
test('a CQ, and a call with nothing else in it, stay whole', () => {
  for (const t of ['CQ CQ CQ de N3RTW N3RTW N3RTW pse k', 'N3RTW N3RTW de AI4ZD AI4ZD', 'N3RTW de AI4ZD k', 'w4xab:3fcqcqcq', 'k', '']) assert.equal(said(t), t);
  assert.deepEqual(framed('N3RTW de AI4ZD k'), [0, 0]); assert.equal(framed('CQ CQ de N3RTW k')[1], 16);
});
test('while text comes in, the callsigns never pass for the message', () => {
  const text = 'AI4ZD de N3RTW Hello there k'; for (let n = 7; n <= 15; n++) { const [a, b] = framed(text.slice(0, n), true); assert.ok(!/[A-Z0-9]/i.test(text.slice(a, b)), text.slice(0, n)); }
  assert.deepEqual(framed(text.slice(0, 20), true), [15, 20]);
});
test('it takes off just what HFchat puts on', () => {
  for (const mode of ['PSK31', 'RTTY 45', 'JTTY', 'Olivia 8/250', 'FSQ 3']) for (const typed of ['Hello there', 'How are you today? 73', 'Bye now sk']) {
    const { text } = compose(typed, { to: 'W4XAB', mine: 'K7XDE', mode }), f = frame(typed, { to: 'W4XAB', mine: 'K7XDE', mode }), own = text.slice(f.before.length, text.length - f.after.length);
    assert.equal(said(text), own.replace(/ sk$/i, ''), `${mode}: ${text}`);
  }
});
test('"btu" at the end is a sign-off, a name after it is not', () => {
  assert.equal(said('W4XAB de K7XDE nice rig btu'), 'nice rig'); assert.equal(said('W4XAB de K7XDE nice rig W4XAB de K7XDE BTU'), 'nice rig'); assert.equal(said('W4XAB de K7XDE nice rig btu Zach'), 'nice rig btu Zach');
});
