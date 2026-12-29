// The tune for switching on 8-bit mode, written for HFchat: its rhythm is CQ in Morse code, played by the kinds of voices an old
// console had, two pulse waves, a triangle and noise. A voice is a list of [note, start, length], in steps; notes are MIDI numbers.

/** When each sign of a text in Morse starts and how long it lasts, in dots. */
export function morse(letters) {
  const out = []; let t = 0;
  for (const letter of letters) { for (const sign of letter) { const n = sign === '-' ? 3 : 1; out.push([t, n]); t += n + 1; } t += 2; }
  return out;
}
const CQ = morse(['-.-.', '--.-']), sing = notes => CQ.map(([t, n], i) => [notes[i], t, n]), STEP = .062;
const LEAD = sing([76, 79, 76, 81, 83, 81, 79, 88]), SECOND = sing([67, 71, 67, 72, 74, 72, 71, 79]), BASS = [[48, 0, 6], [53, 7, 6], [55, 13, 7], [48, 21, 8]], NOISE = [[0, 1], [14, 1], [24, 2]];
const pulse = duty => p => (p < duty ? 1 : -1), triangle = p => Math.round((p < .5 ? 4 * p - 1 : 3 - 4 * p) * 7.5) / 7.5;

// Speakers, Bluetooth ones above all, sleep between sounds and miss the first part of the next. A hiss too soft to hear wakes them first.
export const WAKE = .8;
/** The tune as samples from -1 to 1. */
export function render(rate) {
  const wake = Math.round(WAKE * rate), all = new Float32Array(wake + Math.ceil((29 * STEP + .05) * rate)), out = all.subarray(wake); for (let i = 0; i < wake; i++) all[i] = (Math.random() - .5) * .0006;
  const add = (notes, wave, loud, fade) => { for (const [note, t, n] of notes) {
    const from = Math.round(t * STEP * rate), len = Math.round(n * STEP * rate * .94), hz = 440 * 2 ** ((note - 69) / 12);
    for (let i = 0; i < len; i++) { const s = i / rate; out[from + i] += wave(hz * s % 1) * loud * Math.min(1, i / 60, (len - i) / 200) * Math.max(.25, 1 - Math.floor(s * 30) / 30 * fade); } } };
  add(LEAD, pulse(.25), .16, 1.6); add(SECOND, pulse(.5), .08, 1.6); add(BASS, triangle, .24, 0);
  let r = 1, x = 0;
  for (const [t, n] of NOISE) { const from = Math.round(t * STEP * rate), len = Math.round(n * STEP * rate); for (let i = 0; i < len; i++) { if (i % 6 === 0) { r = r >> 1 | ((r ^ r >> 1) & 1) << 14; x = r & 1 ? 1 : -1; } out[from + i] += x * .07 * (1 - i / len) ** 2; } }
  return all;
}
/** Whether the computer's normal sound comes out at the radio, as happens when Windows makes a radio's sound card its default. */
export function goesToRadio(devices, output, outputLabel) {
  const outs = devices.filter(d => d.kind === 'audiooutput'), normal = outs.find(d => d.deviceId === 'default'), radio = outs.find(d => d.deviceId === output) ?? outs.find(d => outputLabel && d.label === outputLabel);
  if (/USB Audio CODEC/i.test(normal?.label ?? '')) return true;                       // what most radios call themselves
  if (!radio) return false;
  if (!normal) return outs.length === 1;
  return !!radio.groupId && radio.groupId === normal.groupId || !!radio.label && normal.label.endsWith(radio.label);
}
let ctx = null, turn = 0;
export function hush() { turn++; ctx?.close().catch(() => {}); ctx = null; }
/** Plays it once through the computer's normal speakers; stays silent if those are the radio, or while sending. */
export async function jingle({ output, outputLabel, sending }) {
  hush(); const mine = turn;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    if (sending || mine !== turn || goesToRadio(devices, output, outputLabel)) return;
    const me = ctx = new AudioContext({ latencyHint: 'playback' }), sound = render(me.sampleRate), buffer = me.createBuffer(1, sound.length, me.sampleRate), node = me.createBufferSource();
    buffer.copyToChannel(sound, 0); node.buffer = buffer; node.connect(me.destination); node.onended = () => setTimeout(() => { if (ctx === me) hush(); }, 400); await me.resume(); if (ctx === me) node.start();
  } catch { hush(); }                                                                  // only a tune: no message if it can't play
}
