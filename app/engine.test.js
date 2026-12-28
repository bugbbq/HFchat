// The app's WebAssembly engine must read the practice recordings, and must not contain transmit code.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import load from '../ui/public/engine/engine.mjs';

globalThis.self ??= { location: { href: '' } };              // the engine is built for a web worker
const wasm = readFileSync(new URL('../ui/public/engine/engine.wasm', import.meta.url));
const engine = await load({ wasmBinary: wasm });
function decode(mode, file) {
  const wav = readFileSync(new URL('../ui/public/practice/' + file, import.meta.url));
  assert.equal(engine.ccall('rx_open', 'number', ['string', 'number'], [mode, 1500]), 1);
  let text = '';
  for (let at = 44; at + 2048 <= wav.length; at += 2048) {
    for (let i = 0; i < 1024; i++) engine.HEAPF64[(engine._rx_buffer() >> 3) + i] = wav.readInt16LE(at + i * 2) / 32768;
    text += engine.UTF8ToString(engine._rx_feed(1024));
  }
  return text.trim();
}
test('PSK31', () => assert.equal(decode('PSK31', 'psk31.wav'), 'CQ CQ CQ de N0CALL N0CALL. This is a practice recording for Ragchew. If you can read this, PSK31 is working. de N0CALL k'));
test('Olivia', () => assert.equal(decode('Olivia-8/250', 'olivia-8-250.wav'), 'CQ CQ de N0CALL. Practice recording: Olivia 8/250 is working. N0CALL k'));
test('Contestia', () => assert.equal(decode('Contestia-8/250', 'contestia-8-250.wav'), 'CQ CQ DE N0CALL. PRACTICE RECORDING: CONTESTIA 8/250 IS WORKING. N0CALL K'));
test('JTTY', () => assert.equal(decode('JTTY', 'jtty.wav'), 'CQ CQ DE N0CALL. PRACTICE RECORDING: JTTY IS WORKING. N0CALL K'));
test('the scanner finds and names every station on a busy band', () => {
  const wav = readFileSync(new URL('../ui/public/practice/band.wav', import.meta.url)), found = {};
  engine._scan_start();
  for (let at = 44; at + 2048 <= wav.length; at += 2048) {
    for (let i = 0; i < 1024; i++) engine.HEAPF64[(engine._rx_buffer() >> 3) + i] = wav.readInt16LE(at + i * 2) / 32768;
    for (const l of engine.UTF8ToString(engine._scan_feed(1024)).split('\n').filter(Boolean)) { const [id, mode, hz, , text] = l.split('\t'); found[id] = { mode, hz, text: (found[id]?.text ?? '') + text }; }
  }
  const got = Object.values(found).sort((a, b) => a.hz - b.hz);
  assert.deepEqual(got.map(s => s.mode), ['PSK31', 'JTTY', 'Olivia-8/250', 'PSK63', 'Contestia-8/250']);
  [900, 1250, 1700, 2150, 2550].forEach((hz, i) => assert.ok(Math.abs(got[i].hz - hz) < 15, `${got[i].mode} at ${got[i].hz}`));
  ['Q1AAA', 'Q3CCC', 'Q5EEE', 'Q6FFF', 'Q7GGG'].forEach((call, i) => assert.ok(got[i].text.includes(call), got[i].text));
});
test('unknown modes are refused', () => assert.equal(engine.ccall('rx_open', 'number', ['string', 'number'], ['Nonsense', 1500]), 0));
test('receive only', () => assert.doesNotMatch(wasm.toString('latin1'), /MFSK_(Transmitter|Modulator|Encoder)|modulate/));
