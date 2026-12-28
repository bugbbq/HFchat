// The app's WebAssembly engine must read the practice recordings, and must not contain transmit code.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import load from './ui/engine/engine.mjs';

globalThis.self ??= { location: { href: '' } };              // the engine is built for a web worker
const wasm = readFileSync(new URL('./ui/engine/engine.wasm', import.meta.url));
const engine = await load({ wasmBinary: wasm });
function decode(mode, file) {
  const wav = readFileSync(new URL('./ui/practice/' + file, import.meta.url));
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
test('unknown modes are refused', () => assert.equal(engine.ccall('rx_open', 'number', ['string', 'number'], ['Nonsense', 1500]), 0));
test('receive only', () => assert.doesNotMatch(wasm.toString('latin1'), /MFSK_(Transmitter|Modulator|Encoder)/));
