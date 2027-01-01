// What the transmit engine makes must be read back exactly by the receive engine, stay in its channel and never clip.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import loadRx from '../ui/public/engine/engine.mjs';
import loadTx from '../ui/public/engine/engine-tx.mjs';

globalThis.self ??= { location: { href: '' } };
const at = f => ({ wasmBinary: readFileSync(new URL('../ui/public/engine/' + f, import.meta.url)) });
const rx = await loadRx(at('engine.wasm')), tx = await loadTx(at('engine-tx.wasm'));
function make(mode, hz, text) { const n = tx.ccall('tx_make', 'number', ['string', 'number', 'string'], [mode, hz, text]), p = tx._tx_sound() >> 2; return tx.HEAPF32.slice(p, p + n); }
function read(mode, hz, sound) {
  rx.ccall('rx_open', 'number', ['string', 'number'], [mode, hz]); let out = ''; const all = new Float64Array(8000 * 2 + Math.ceil(sound.length / 6) + 8000 * 8);
  for (let i = 0; i < sound.length / 6; i++) all[8000 * 2 + i] = sound[i * 6];
  let seed = 1; // the same noise every time
  for (let i = 0; i < all.length; i++) { seed = seed * 16807 % 2147483647; all[i] += (seed / 2147483647 - .5) * .02; }
  for (let i = 0; i + 1024 <= all.length; i += 1024) { rx.HEAPF64.set(all.subarray(i, i + 1024), rx._rx_buffer() >> 3); out += rx.UTF8ToString(rx._rx_feed(1024)); }
  return out.trim();
}
// Share of the power outside hz +/- half, measured a tone at a time over the middle of the signal.
function outside(sound, hz, half) {
  const N = 48000, x = sound.subarray(Math.floor(sound.length / 2) - N / 2, Math.floor(sound.length / 2) + N / 2); let inn = 0, out = 0;
  for (let f = 50; f < 9000; f += f > hz - half - 100 && f < hz + half + 100 ? 2 : 50) { const c = 2 * Math.cos(2 * Math.PI * f / 48000); let a = 0, b = 0; for (let i = 0; i < N; i++) { const w = .5 - .5 * Math.cos(2 * Math.PI * i / N), s = x[i] * w + c * a - b; b = a; a = s; } const p = a * a + b * b - c * a * b; if (Math.abs(f - hz) <= half) inn = Math.max(inn, p); else out = Math.max(out, p); }
  return 10 * Math.log10(out / inn);
}
for (const [mode, half] of [['PSK31', 60], ['PSK63', 120], ['Olivia-8/250', 250], ['Olivia-8/500', 500], ['Olivia-16/500', 400], ['Contestia-8/250', 250], ['Contestia-8/500', 500]]) test(mode, () => {
  for (const hz of [700, 1500, 2400]) for (const text of ['W4XAB de N0CALL Hello there, 73! How is the weather? k', 'CQ CQ de N0CALL N0CALL pse k', 'a de N0CALL xk']) {
    // The receiver sometimes reads stray letters from the noise before or after a signal; what was sent must be there whole.
    const want = mode.startsWith('C') ? text.toUpperCase() : text, got = read(mode, hz, make(mode, hz, text)); assert.ok(got.includes(want), got);
  }
  const s = make(mode, 1500, 'CQ CQ de N0CALL N0CALL pse k, and some more text to measure'); let top = 0; for (const v of s) top = Math.max(top, Math.abs(v)); assert.ok(top > .8 && top < .96, `peak ${top}`); assert.ok(Math.abs(s[0]) < .01 && Math.abs(s.at(-1)) < .01);
  const db = outside(s, 1500, half); assert.ok(db < -40, `${db.toFixed(0)} dB outside the channel`);
});
test('the test signal: a tone, then the callsign', () => { const s = make('Test', 1500, 'test de N0CALL'); assert.ok(s.length / 48000 > 11 && s.length / 48000 < 18); assert.match(read('PSK31', 1500, s.subarray(48000 * 8.1)), /^test de N0CALL/); });
test('JTTY', () => {
  // The first line of each is checked against WSJT-X's own sound and receiver in engine/RESULTS.md.
  for (const hz of [700, 1500, 2400]) for (const text of ['CQ W9XYZ CQ', 'W4XAB DE W9XYZ HI RUTH, FN42 HERE. 599 123', 'TU W4XAB CQ', '32F NB AGN? 1D EMA K1ABC', 'HELLO', 'W9XYZ/P DE N0CALL 007'])
    assert.equal(read('JTTY', hz, make('JTTY', hz, text)), text);
  assert.equal(make('JTTY', 1500, 'cq w9xyz cq').length, 59 * .032 * 48000);                                   // one frame
  const long = 'W4XAB DE W9XYZ ' + 'THE QUICK BROWN FOX JUMPS OVER 13 LAZY DOGS. '.repeat(5).trim(), got = read('JTTY', 1500, make('JTTY', 1500, long)).split('\n');
  assert.equal(got.map(s => s.trim()).join(' '), long); assert.ok(got.length > 2 && got.every(s => s.length <= 80), 'split into messages of 80 characters');
  assert.equal(make('JTTY', 1500, '   ').length, 0);
  const s = make('JTTY', 1500, long); let top = 0; for (const v of s) top = Math.max(top, Math.abs(v)); assert.ok(top > .8 && top < .96, `peak ${top}`); assert.ok(Math.abs(s[0]) < .01 && Math.abs(s.at(-1)) < .01);
  const db = outside(s, 1500, 150); assert.ok(db < -40, `${db.toFixed(0)} dB outside the channel`);
});
test('Olivia and Contestia start and end with low, high, low, high, as in fldigi', () => {
  const at = (s, from, hz) => { let a = 0, b = 0; for (let i = 0; i < 9600; i++) { a += s[from + i] * Math.cos(2 * Math.PI * hz * i / 48000); b += s[from + i] * Math.sin(2 * Math.PI * hz * i / 48000); } return Math.hypot(a, b) / 4800; };
  for (const [mode, half] of [['Olivia-8/250', 125], ['Contestia-4/500', 250]]) {
    const s = make(mode, 1500, 'CQ de N0CALL'), starts = tx.HEAP32[tx._tx_starts(0) >> 2]; assert.equal(starts, 48000);
    for (const begin of [0, s.length - 48000]) [-1, 1, -1, 1].forEach((side, i) => { const from = begin + i * 12000 + 1200; assert.ok(at(s, from, 1500 + side * half) > .8, `${mode} tone ${i}`); assert.ok(at(s, from, 1500 - side * half) < .05, `${mode} tone ${i}`); });
  }
  assert.ok(Math.abs(make('MFSK-16', 1500, 'CQ')[0]) < .01);
});
test('refuses what it cannot send', () => { assert.equal(make('Nonsense', 1500, 'x').length, 0); });

// Types a message a few letters at a time while it is on the air, as the app does, and returns the sound the radio would get.
function typed(mode, hz, words, { ahead = .6, tail = ' k' } = {}) {
  let text = words[0], sound = make(mode, hz, text + tail), said = text, late = 0; const got = [];
  for (const w of words.slice(1)) {
    const from = Math.round(sound.length - ahead * 48000 - (tail ? 0 : 0)), start = tx._tx_starts(0) >> 2, last = tx.HEAP32[start + said.length] ?? sound.length;
    const at = Math.max(0, Math.min(from, last - Math.round(ahead * 48000))), n = tx.ccall('tx_change', 'number', ['string', 'number'], [said + w + tail, at]);
    if (!n) { late++; continue; }
    const p = tx._tx_sound() >> 2, next = new Float32Array(n); next.set(sound.subarray(0, at)); next.set(tx.HEAPF32.subarray(p, p + n - at), at);
    let jump = 0; for (let i = Math.max(1, at - 200); i < Math.min(n, at + 200); i++) jump = Math.max(jump, Math.abs(next[i] - next[i - 1])); got.push(jump);
    tx._tx_keep(); sound = next; said += w;
  }
  return { sound, said, late, jump: Math.max(0, ...got) };
}
for (const mode of ['PSK31', 'PSK63', 'JTTY', 'Olivia-8/250', 'Olivia-16/500', 'Contestia-8/500']) test(`${mode}: typing while sending`, () => {
  const words = ['W4XAB de W9XYZ HELLO RUTH', ', NI', 'CE TO MEET Y', 'OU. THE R', 'IG', ' IS AN FTDX10', ' AND', ' IT RAINS HERE', ' TODAY 73'], tail = mode === 'JTTY' ? '' : ' k';
  const { sound, said, late, jump } = typed(mode, 1500, mode === 'JTTY' ? words.map(w => w.toUpperCase()) : words, { tail }), want = (said + tail);
  assert.equal(late, 0); assert.ok(jump < .35, `a jump of ${jump} at a join`);
  const got = read(mode, 1500, sound).replace(/\s+/g, ' '), flat = mode.startsWith('C') ? want.toUpperCase() : want; assert.ok(got.includes(flat), got);
  if (mode !== 'JTTY') assert.deepEqual(sound.length, make(mode, 1500, want).length);
});
test('a change that comes too late is refused, and leaves the message as it was', () => {
  for (const mode of ['PSK31', 'JTTY', 'Olivia-8/250']) {
    const s = make(mode, 1500, 'W4XAB DE W9XYZ HELLO THERE'), change = (t, at) => tx.ccall('tx_change', 'number', ['string', 'number'], [t, at]);
    assert.equal(change('W4XAB DE K1ABC HELLO THERE', Math.round(s.length * .8)), 0, mode); assert.equal(change('W4XAB DE W9XYZ HELLO THERE AND MORE', s.length - 10), 0, mode); assert.equal(change('', 100), 0);
    assert.ok(change('W4XAB DE W9XYZ HELLO', Math.round(s.length * .3)) > 0, mode);
  }
});
