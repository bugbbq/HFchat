// The app's WebAssembly engine must read the practice recordings, and must not contain transmit code.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import load from '../ui/public/engine/engine.mjs';

globalThis.self ??= { location: { href: '' } };              // the engine is built for a web worker
const wasm = readFileSync(new URL('../ui/public/engine/engine.wasm', import.meta.url));
const engine = await load({ wasmBinary: wasm });
function decode(mode, file) {
  const wav = readFileSync(new URL('../engine/samples/practice-' + file, import.meta.url));
  assert.equal(engine.ccall('rx_open', 'number', ['string', 'number'], [mode, 1500]), 1);
  let text = '';
  for (let at = 44; at + 2048 <= wav.length; at += 2048) {
    for (let i = 0; i < 1024; i++) engine.HEAPF64[(engine._rx_buffer() >> 3) + i] = wav.readInt16LE(at + i * 2) / 32768;
    text += engine.UTF8ToString(engine._rx_feed(1024));
  }
  return text.trim();
}
test('PSK31', () => assert.equal(decode('PSK31', 'psk31.wav'), 'CQ CQ CQ de N0CALL N0CALL. This is a practice recording for HFchat. If you can read this, PSK31 is working. de N0CALL k'));
test('Olivia', () => assert.equal(decode('Olivia-8/250', 'olivia-8-250.wav'), 'CQ CQ de N0CALL. Practice recording: Olivia 8/250 is working. N0CALL k'));
test('Contestia', () => assert.equal(decode('Contestia-8/250', 'contestia-8-250.wav'), 'CQ CQ DE N0CALL. PRACTICE RECORDING: CONTESTIA 8/250 IS WORKING. N0CALL K'));
test('JTTY', () => assert.equal(decode('JTTY', 'jtty.wav'), 'CQ CQ DE N0CALL. PRACTICE RECORDING: JTTY IS WORKING. N0CALL K'));
test('the scanner finds and names every station on a busy band', () => {
  const wav = readFileSync(new URL('../engine/samples/practice-band.wav', import.meta.url)), found = {};
  engine._scan_start();
  for (let at = 44; at + 2048 <= wav.length; at += 2048) {
    for (let i = 0; i < 1024; i++) engine.HEAPF64[(engine._rx_buffer() >> 3) + i] = wav.readInt16LE(at + i * 2) / 32768;
    for (const l of engine.UTF8ToString(engine._scan_feed(1024)).split('\n').filter(Boolean)) { const [id, mode, hz, , , text] = l.split('\t'); found[id] = { mode, hz, text: (found[id]?.text ?? '') + text }; }
  }
  const got = Object.values(found).sort((a, b) => a.hz - b.hz);
  assert.deepEqual(got.map(s => s.mode), ['PSK31', 'JTTY', 'Olivia-8/250', 'PSK63', 'Contestia-8/250']);
  [900, 1250, 1700, 2150, 2550].forEach((hz, i) => assert.ok(Math.abs(got[i].hz - hz) < 15, `${got[i].mode} at ${got[i].hz}`));
  ['Q1AAA', 'Q3CCC', 'Q5EEE', 'Q6FFF', 'Q7GGG'].forEach((call, i) => assert.ok(got[i].text.includes(call), got[i].text));
});
test('letters lost in noise are marked, clear ones are not, and the squelch hides text but not that someone is sending', () => {
  const wav = readFileSync(new URL('../engine/samples/practice-psk31.wav', import.meta.url)); let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, hear = (noise, squelch) => {
    engine.ccall('rx_open', 'number', ['string', 'number'], ['PSK31', 1500]); engine._rx_squelch(squelch); let text = '', marks = '', sending = 0;
    for (let at = 44; at + 2048 <= wav.length; at += 2048) {
      for (let i = 0; i < 1024; i++) engine.HEAPF64[(engine._rx_buffer() >> 3) + i] = wav.readInt16LE(at + i * 2) / 32768 + noise * Math.sqrt(-2 * Math.log(rand())) * Math.cos(6.2831853 * rand());
      const got = engine.UTF8ToString(engine._rx_feed(1024)); text += got; marks += got && engine.UTF8ToString(engine._rx_doubts()); sending += engine._rx_active();
    }
    assert.equal(marks.length, text.length); return { text, sending, doubtful: marks.split('?').length - 1 };
  };
  const clear = hear(0, .4), poor = hear(2.2, .2), shut = hear(1.2, .8), same = hear(1.2, .4);
  assert.ok(clear.doubtful <= 1, `${clear.doubtful} marked in clean text`); assert.ok(poor.doubtful > 5, `${poor.doubtful} marked in: ${poor.text}`);
  assert.ok(shut.text.length < same.text.length / 2, `${shut.text.length} of ${same.text.length} letters`); assert.ok(shut.sending > same.sending * .8 && shut.sending > 50);
});
test('unknown modes are refused', () => assert.equal(engine.ccall('rx_open', 'number', ['string', 'number'], ['Nonsense', 1500]), 0));
test('receive only', () => assert.doesNotMatch(wasm.toString('latin1'), /MFSK_(Transmitter|Modulator|Encoder)|modulate/));
test('PSK31 stays on a signal that drifts, and finds its middle when tuned to one side', () => {
  const wav = readFileSync(new URL('../engine/samples/practice-psk31.wav', import.meta.url)), N = (wav.length - 44) >> 1, hear = (hz, drift) => {
    engine.ccall('rx_open', 'number', ['string', 'number'], ['PSK31', hz]); engine._rx_squelch(.4); let text = '', pos = 0;
    const at = i => (i + 1 < N ? wav.readInt16LE(44 + i * 2) / 32768 : 0);
    for (let n = 0; pos < N + 4000;) { for (let i = 0; i < 1024; i++, n++) { const k = Math.floor(pos); engine.HEAPF64[(engine._rx_buffer() >> 3) + i] = at(k) + (at(k + 1) - at(k)) * (pos - k); pos += 1 + drift * n / 8000 / 1500; } text += engine.UTF8ToString(engine._rx_feed(1024)); }
    return { text, hz: engine._rx_tuned() };
  };
  const far = hear(1500, .8); assert.ok(far.text.includes('PSK31 is working. de N0CALL k'), far.text); assert.ok(far.hz > 1519, `${far.hz}`);
  for (const off of [-15, -12, 12]) { const got = hear(1500 + off, 0); assert.ok(got.text.includes('If you can read this, PSK31 is working.'), got.text); assert.ok(Math.abs(got.hz - 1500) < 2, `${got.hz}`); }
});
