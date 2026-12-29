import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spans, turns } from './calls.js';
import { clean, cut, doubtful, runs } from './copy.js';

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
  assert.equal(doubtful([m(100, 0), m(100, 100, true)]), 0, 'not what the operator sent'); assert.equal(doubtful([{ text: 'x'.repeat(99), doubt: null }]), null);
});
