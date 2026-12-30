import assert from 'node:assert/strict';
import { test } from 'node:test';
import { report } from './report.js';

const words = 'Good evening and thanks for the call, fine signal here tonight', m = (snr, bad = 0, more) => ({ text: words, doubt: bad ? '?'.repeat(Math.round(bad * words.length)).padStart(words.length, '.') : null, snr, me: false, ...more });
test('stronger signals get a higher S', () => { assert.deepEqual([-30, -14, -8, 0, 4, 10, 20, 40].map(d => report([m(d)])), ['519', '539', '549', '569', '569', '579', '599', '599']); });
test('doubtful letters lower the R', () => { assert.deepEqual([0, .08, .2, .4, .8].map(b => report([m(10, b)])), ['579', '479', '379', '279', '179']); });
test('clean messages count along with poor ones', () => { assert.equal(report([m(10), m(10), m(10), m(10, .3)]), '479'); assert.equal(report([m(10, .3), ...Array(6).fill(m(10))]), '579'); });
test('nothing without a measured signal, enough letters, or anything of theirs', () => { assert.equal(report([m(null)]), null); assert.equal(report([{ text: 'hi k', snr: 5 }]), null); assert.equal(report([m(5, 0, { me: true })]), null); assert.equal(report([]), null); });
test('letters missed while the decoder finds the signal do not count', () => { const at = d => report([m(10, 0, { doubt: d.padEnd(words.length, '.') })]); assert.equal(at('??.??'), '579'); assert.equal(at('??.??..........????'), '479'); assert.equal(at('?'.repeat(20)), '279'); assert.equal(report([{ text: 'Good evening', doubt: '????........', snr: 10 }]), null, 'too little is left'); });
