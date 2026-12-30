import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spans, turns } from './calls.js';
import { clean, cut, doubtful, noise, runs, trimEnd } from './copy.js';

test('marks stay with their letters when text is cleaned', () => {
  assert.deepEqual(clean('a\r\nb\ufffdc\rd', '.??..???'.slice(0, 8)), ['a\nbc\nd', '.?.???']);
  assert.deepEqual(clean('Grüße', '..?..'), ['Grüße', '..?..']); assert.deepEqual(clean('abc', '?'), ['abc', '...'], 'marks that do not fit are dropped');
});
test('and when a message is split or trimmed', () => {
  assert.deepEqual(cut({ text: ' ab c ', doubt: '?.?..?' }), { text: 'ab c', doubt: '.?..' }); assert.deepEqual(cut({ text: 'ab' }), { text: 'ab', doubt: null });
  const text = 'K7XDE de W1AW good copy k  W1AW de K7XDE thanks k', doubt = [...text].map(c => (c === 'k' ? '?' : '.')).join('');
  const parts = spans(text).map(([a, b]) => cut({ text, doubt }, a, b)); assert.deepEqual(parts.map(p => p.text), turns(text)); assert.equal(parts.length, 2);
  for (const p of parts) assert.equal([...p.text].map(c => (c === 'k' ? '?' : '.')).join(''), p.doubt);
});
test('runs of doubtful letters', () => {
  assert.deepEqual(runs('Hi Zhat is', '...??....?'), [{ text: 'Hi ', unsure: false }, { text: 'Zh', unsure: true }, { text: 'at i', unsure: false }, { text: 's', unsure: true }]);
  assert.deepEqual(runs('ab cd', '.???.'), [{ text: 'a', unsure: false }, { text: 'b c', unsure: true }, { text: 'd', unsure: false }]);
  assert.equal(runs('ab', null).length, 1); assert.equal(runs('ab', '?').length, 1);
});
test('how poor the copy is', () => {
  const m = (n, bad, me = false) => ({ me, text: 'x'.repeat(n), doubt: '?'.repeat(bad) + '.'.repeat(n - bad) });
  assert.equal(doubtful([m(50, 25)]), null); assert.equal(doubtful([m(100, 20)]), .2); assert.equal(doubtful([m(100, 100), m(200, 0)]), 0, 'only the latest counts');
  assert.equal(doubtful([m(100, 0), m(100, 100, true)]), 0, 'not what the operator sent'); assert.equal(doubtful([{ text: 'x'.repeat(99), doubt: null }]), 0, 'saved without marks: all of it was clear');
});
test('noise is told from short messages', () => {                        // the pieces are from a real contact
  const all = t => ({ text: t, doubt: '?'.repeat(t.length) }), sure = t => ({ text: t, doubt: '.'.repeat(t.length) });
  for (const t of ['ett', 'iw', 'q_pY', 'e&&', '8kK', '"itQ9qA|', 'mD,(<Wty(c,qzVv', 'hOF\np`kS(pM_']) assert.ok(noise(all(t)), t);
  for (const t of ['-', ')r', ' ', 'e']) assert.ok(noise(sure(t)), t);
  for (const t of ['AI4', 'OK', '73', 'de N0TU N0TU k', 'no marks']) assert.ok(!noise(sure(t)) && !noise({ text: t, doubt: null }), t);
  assert.ok(!noise(all('a long message that is hard to read all the way through')));
});
test('noise after the end of a message is cut off, and nothing else', () => {
  const text = 'de N0TU N0TU kP_<v/8aw]', doubt = '.'.repeat(14) + '?'.repeat(9); assert.deepEqual(trimEnd({ text, doubt }), { text: 'de N0TU N0TU k', doubt: '.'.repeat(14) });
  const open = { text: 'the park was xq9z~', doubt: '.............?????' }; assert.deepEqual(trimEnd(open), open); assert.deepEqual(trimEnd({ text: 'x k', doubt: null }), { text: 'x k', doubt: null });
});
