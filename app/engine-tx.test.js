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
  for (let i = 0; i < all.length; i++) all[i] += (Math.random() - .5) * .02;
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
test('refuses what it cannot send', () => { assert.equal(make('Nonsense', 1500, 'x').length, 0); });
