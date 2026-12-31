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
function read(mode, hz, sound, after = 8, loud = .02) {
  rx.ccall('rx_open', 'number', ['string', 'number'], [mode, hz]); let out = ''; const all = new Float64Array(8000 * 2 + Math.ceil(sound.length / 6) + 8000 * after);
  for (let i = 0; i < sound.length / 6; i++) all[8000 * 2 + i] = sound[i * 6];
  let seed = 1; // the same noise every time
  for (let i = 0; i < all.length; i++) { seed = seed * 16807 % 2147483647; all[i] += (seed / 2147483647 - .5) * loud; }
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
for (const speed of ['2', '3', '4.5', '6']) test(`FSQ ${speed} is read whatever speed is chosen`, () => {
  const got = read(speed === '3' ? 'FSQ-6' : 'FSQ-3', 1500, make(`FSQ-${speed}`, 1500, 'CQ de N0CALL Hello there'), 25); assert.ok(got.includes('CQ de N0CALL Hello there'), got);
});
// Levels in dB against the noise in 2500 Hz, where reading each block only once got a tenth of the letters wrong or more.
for (const [mode, db] of [['Olivia 8/250', -15.5], ['Olivia 8/500', -12.5], ['Contestia 8/250', -13.5]]) test(`${mode}: a weak signal`, () => {
  const text = flat(mode, 'W4XAB de N0CALL Good evening Ruth, solid copy tonight k'), s = make(engineName(mode), 1500, text); let power = 0; for (const v of s) power += v * v / s.length;
  const got = read(engineName(mode), 1500, s, 8, Math.sqrt(power / 10 ** (db / 10) / .625 * 12)); let same = 0; for (const w of text.split(' ')) if (got.includes(w)) same++;
  assert.ok(same >= 8, got); assert.ok(got.length < text.length + 6, got);
});
for (const mode of ['Olivia 8/250', 'Contestia 8/250']) test(`${mode}: another mode is not read as letters`, () => {
  for (const other of ['Olivia 16/250', 'MFSK 16', 'PSK31']) assert.equal(read(engineName(mode), 1500, make(engineName(other), 1500, 'CQ CQ de N0CALL N0CALL Hello there, 73! k')), '', other);
});
/** The signals the scanner names, given a transmission. */
function scan(sound, on = 1) {
  rx._scan_start(); rx._scan_rsid(on); const all = new Float64Array(8000 * 3 + Math.ceil(sound.length / 6)), told = [];
  for (let i = 0; i < sound.length / 6; i++) all[8000 * 3 + i] = sound[i * 6]; let seed = 1; for (let i = 0; i < all.length; i++) { seed = seed * 16807 % 2147483647; all[i] += (seed / 2147483647 - .5) * .02; }
  for (let i = 0; i + 1024 <= all.length; i += 1024) { rx.HEAPF64.set(all.subarray(i, i + 1024), rx._rx_buffer() >> 3); for (const l of rx.UTF8ToString(rx._scan_feed(1024)).split('\n')) { const [, mode, hz, , t] = l.split('\t'); if (t === '1') told.push([mode, Number(hz)]); } }
  rx._scan_rsid(1); return told;
}
for (const mode of ['PSK31', 'THOR 11', 'Olivia 8/250', 'RTTY 45', 'THOR 25x4', 'IFKP 1', 'FSQ 3']) test(`${mode}: an RSID before the message`, () => {
  const text = flat(mode, 'CQ de N0CALL'), plain = make(engineName(mode), 1300, text); tx._tx_rsid(1); const s = make(engineName(mode), 1300, text), first = tx.HEAP32[tx._tx_starts(0) >> 2]; tx._tx_rsid(0);
  if (mode === 'FSQ 3') { assert.equal(s.length, plain.length); return; }                             // it has none
  const more = (s.length - plain.length) / 48000; assert.ok(Math.abs(more - (mode === 'THOR 25x4' || mode === 'IFKP 1' ? 4.18 : 1.86)) < .02, `${more} s`); assert.ok(first >= more * 48000 - 1);
  let top = 0; for (const v of s) top = Math.max(top, Math.abs(v)); assert.ok(top > .5 && top < .99, `peak ${top}`); assert.ok(outside(s.subarray(0, 48000 * 1.3), 1300, 200) < -25);
  const told = scan(s.subarray(0, 48000 * 6)); assert.equal(told.length, 1); assert.equal(told[0][0], engineName(mode)); assert.ok(Math.abs(told[0][1] - 1300) < 4, `${told[0][1]} Hz`); assert.equal(scan(s.subarray(0, 48000 * 4), 0).length, 0);
  assert.ok(read(engineName(mode), 1300, s, 8).includes(text));
});
