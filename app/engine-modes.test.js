// The same checks as in engine-tx.test.js, for every other mode in the list.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import loadRx from '../ui/public/engine/engine.mjs';
import loadTx from '../ui/public/engine/engine-tx.mjs';
import { MODES, engineName } from '../ui/src/modes.js';

globalThis.self ??= { location: { href: '' } };
const at = f => ({ wasmBinary: readFileSync(new URL('../ui/public/engine/' + f, import.meta.url)) });
const rx = await loadRx(at('engine.wasm')), tx = await loadTx(at('engine-tx.wasm'));
function make(mode, hz, text) { const n = tx.ccall('tx_make', 'number', ['string', 'number', 'string'], [mode, hz, text]), p = tx._tx_sound() >> 2; return tx.HEAPF32.slice(p, p + n); }
function read(mode, hz, sound, after = 8) {
  rx.ccall('rx_open', 'number', ['string', 'number'], [mode, hz]); let out = ''; const all = new Float64Array(8000 * 2 + Math.ceil(sound.length / 6) + 8000 * after);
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
const flat = (mode, s) => (/^(Contestia|RTTY)/.test(mode) ? s.toUpperCase() : s), NEW = Object.keys(MODES).filter(m => !['PSK31', 'PSK63', 'JTTY', 'Olivia 8/250', 'Olivia 8/500', 'Olivia 16/500', 'Contestia 8/250', 'Contestia 8/500'].includes(m));
for (const mode of NEW) test(mode, () => {
  const text = MODES[mode].wpm < 20 ? 'CQ de N0CALL 73' : 'W4XAB de N0CALL Hello there, 73! How is the weather? k', s = make(engineName(mode), 1500, flat(mode, text)); let top = 0; for (const v of s) top = Math.max(top, Math.abs(v));
  assert.ok(top > .5 && top < .99, `peak ${top}`); assert.ok(Math.abs(s[0]) < .01 && Math.abs(s.at(-1)) < .01);
  const got = read(engineName(mode), 1500, s, MODES[mode].wpm < 20 ? 25 : 8); assert.ok(got.includes(flat(mode, text)), got);
  const long = s.length > 96000 ? s : make(engineName(mode), 1500, text.repeat(4)), db = outside(long, 1500, Math.max(MODES[mode].width, 60) * 1.25); assert.ok(db < -30, `${db.toFixed(0)} dB outside the channel`);
});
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
for (const mode of ['PSK250', 'QPSK63', 'RTTY 45', 'THOR 22', 'THOR 50x1', 'MFSK 32', 'DominoEX 22', 'FSQ 6', 'IFKP 2', 'MT63 1000S']) test(`${mode}: typing while sending`, () => {
  const words = ['W4XAB de W9XYZ HELLO RUTH', ', NI', 'CE TO MEET Y', 'OU. THE R', 'IG', ' IS AN FTDX10', ' AND', ' IT RAINS HERE'].map(w => flat(mode, w)), tail = flat(mode, ' k');
  const { sound, said, late, jump } = typed(engineName(mode), 1500, words, { tail }), want = said + tail;
  assert.equal(late, 0); assert.ok(jump < .5, `a jump of ${jump} at a join`);
  const got = read(engineName(mode), 1500, sound).replace(/\s+/g, ' '); assert.ok(got.includes(want), got);
});
