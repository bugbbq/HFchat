// The sound input, the two decoders, the waterfall's picture and the radio.
import { activity, piece, latestOnly } from './calls.js';
import * as messages from './messages.js';
import { MODES, callingHz, engineName, modeName } from './modes.js';
import { aimAt, familyOf } from './spotting.js';
import { ask, createStore, settings } from './store.js';

const RATE = 48000, FFT = 16384, HZ = RATE / FFT;
export const PRACTICE = { 'practice:band': ['PSK31', 'A busy band', 'band.ogg', 900], 'practice:psk31': ['PSK31', 'PSK31', 'psk31.ogg', 1500], 'practice:jtty': ['JTTY', 'JTTY', 'jtty.ogg', 1500], 'practice:olivia': ['Olivia 8/250', 'Olivia 8/250', 'olivia-8-250.ogg', 1500], 'practice:contestia': ['Contestia 8/250', 'Contestia 8/250', 'contestia-8-250.ogg', 1500] };
export const rx = createStore({ inputs: [], source: '', level: 0, steady: 0, hidden: false, peak: 0, snr: null, last: null, home: settings.get().hz, meters: null, note: 'Starting', warn: false, listening: false, signals: [], checking: false, rig: { status: 'offline', message: 'Connecting to the radio', freq: null, band: null, mode: null }, tuning: false });
const note = (text, warn = false) => { const s = rx.get(); if (s.note !== text || s.warn !== warn) rx.set({ note: text, warn }); };

// ---- Decoders: one follows the tuned signal, the other watches the whole band.
const decoder = new Worker('./decoder.js', { type: 'module' }), scanner = new Worker('./scanner.js', { type: 'module' });
let deafSince = 0, session = 0, run = 0, asked = 0, zeroSince = 0, loudUntil = 0, listening = '', signals = new Map(); const answers = new Map();
const ready = [decoder, scanner].map(w => new Promise(done => w.addEventListener('message', e => { if (e.data.ready) done(); })));
for (const w of [decoder, scanner]) w.onerror = () => note("The decoder couldn't start. Please close HFchat and open it again.", true);
decoder.addEventListener('message', ({ data }) => {
  if (data.problem) note(data.problem, true);
  if ('text' in data && data.id === session) messages.received(data.text, data.active, data.marks, data.heard);
  if ('level' in data && listening) {
    const now = performance.now();
    peaks = [...peaks.filter(p => now - p.at < HOLD), { at: now, v: data.steady }]; const snr = Number.isFinite(data.snr) ? Math.round(data.snr) : null;
    rx.set({ snr, last: snr ?? rx.get().last, peak: Math.max(...peaks.map(p => p.v)), steady: data.steady, hidden: hides(data.steady), level: Math.max(0, Math.min(1, 1 + Math.log10(data.level + 1e-6) / 3.5)) });
    if (data.tuned?.id === session) stay(data.tuned.hz);
    if (data.peak > 1e-5) zeroSince = now;
    if (data.peak > 0.98) loudUntil = now + 3000;
    if (now - zeroSince > 3000) note('No sound is coming from the radio', true);
    else if (now < loudUntil) note("The sound is too strong. Turn down the radio's USB output level.", true);
    else note(listening);
  }
});
scanner.addEventListener('message', ({ data }) => {
  if (data.ask) { answers.get(data.ask)?.(data); answers.delete(data.ask); }
  if (data.run !== run || !data.signals) return;
  for (const s of data.signals) {
    if (s.mode === 'Gone') { signals.delete(s.id); continue; }                  // a wrong guess, withdrawn
    const old = signals.get(s.id), was = old?.call ?? null, text = ((old?.text ?? '') + (old && !old.on && s.on ? ' ' : '') + s.fresh).replace(/\s+/g, ' ').slice(-400);
    // Once a station is known, text without a signature doesn't change what the signal is doing.
    const a = activity(text, settings.get().call || null), said = a.call ? a : { kind: old?.kind ?? 'unknown', call: was, other: old?.other ?? null };
    signals.set(s.id, { id: s.id, mode: modeName(s.mode), hz: s.hz, on: s.on, text, ...said, call: piece(said.call, was) ? was : said.call, last: s.on || s.fresh ? Date.now() : old?.last ?? Date.now() });
  }
  publish();
  for (const s of data.signals) if (s.told) heardRsid({ mode: modeName(s.mode), hz: s.hz });
});
let heardRsid = () => {};
/** Calls back with { mode, hz } for each RSID heard. */
export const onRsid = f => { heardRsid = f; };
const KEEP = { you: 600, with: 600, cq: 180 };                            // seconds a signal stays listed after it stops
const publish = () => {
  if (deafSince) return;                                       // nothing can be heard while sending, so nothing has gone
  const list = [...signals.values()].map(s => {
    // The station in the operator's own contact stays that, also when its callsign is missing or misread for a while.
    const p = s.kind === 'me' ? null : messages.partnerAt(s); return p && s.kind !== 'cq' && messages.isPartner(s.call, p) ? { ...s, call: p, kind: 'with', other: null } : s;
  }).filter(s => { const keep = Date.now() - s.last <= (KEEP[s.kind] ?? 90) * 1000; if (!keep) signals.delete(s.id); return keep && s.hz + MODES[s.mode].width / 2 < settings.get().span + 100; });    // what is off the waterfall can't be labelled there
  const now = latestOnly(list); for (const s of list) if (!now.includes(s)) signals.delete(s.id);
  rx.set({ signals: now.sort((a, b) => a.hz - b.hz) }); settle(now); seek(now);
};
setInterval(publish, 5000);
function rescan() { run++; signals = new Map(); scanner.postMessage({ restart: run }); publish(); }

function tune() {
  clearTimeout(resting); resting = 0;
  const { mode, hz } = settings.get(); peaks = []; rx.set({ snr: null, last: null, peak: 0 });
  decoder.postMessage({ open: { id: ++session, mode: engineName(mode), hz, back: messages.retune({ mode, hz }) } });
}
// The decoder's scale runs to 1, but above .8 even clean signals in some modes are hidden. 50 is the usual setting.
export const onScale = steady => Math.min(100, steady / .8 * 100);
// As in the engine: text starts when the signal passes the squelch, and goes on through a fade until it is well below it.
const hides = steady => { const s = settings.get(), now = onScale(steady); return s.mode !== 'JTTY' && now <= (rx.get().hidden ? s.squelch : s.squelch * .75); };
/** How good a signal must be before its text shows, 0 to 100. Whether someone is sending is noticed all the same. */
export function setSquelch(squelch) { settings.set({ squelch }); decoder.postMessage({ squelch: squelch / 100 * .8 }); }
let peaks = []; const HOLD = 15000;                            // the best signal of the last 15 seconds is marked on the squelch
const clamp = hz => Math.round(Math.max(100, Math.min(settings.get().span - 100, hz)));
export function select(mode, hz) { settings.set({ mode, hz: clamp(hz) }); home(); tune(); }
/** Moves the tuned spot along. The decoder follows once it rests, as a wheel sends many small steps. */
export function nudge(by) { settings.set({ hz: clamp(settings.get().hz + by) }); home(); session++; clearTimeout(resting); resting = setTimeout(() => { resting = 0; tune(); }, 180); }
let resting = 0;

// ---- AFC: stays on a signal that drifts or wasn't hit exactly, and finds one close by. Never further than `reach` from where the operator tuned.
let found = false;                                             // has the scanner also heard a signal where the decoder is? Then others nearby are somebody else
const home = () => { found = false; rx.set({ home: settings.get().hz }); };
const within = hz => settings.get().afc && !deafSince && !resting && !aim && Math.abs(hz - rx.get().home) <= settings.get().reach;
const shift = hz => { const { mode } = settings.get(); settings.set({ hz: clamp(hz) }); messages.follow({ mode, hz: settings.get().hz }); };
const heardAt = (list, hz) => list.some(s => s.on && s.mode === settings.get().mode && Math.abs(s.hz - hz) < 8);
/** The decoder has the signal, and knows better where its middle is. A jump counts only if the scanner hears something there too. */
function stay(hz) { if (rx.get().hidden || !within(hz) || (Math.abs(hz - settings.get().hz) > 10 && !heardAt(rx.get().signals, hz))) return; if (Math.abs(hz - settings.get().hz) >= 2) shift(hz); }
/** The scanner has found a signal in this mode nearby, and the decoder has nothing, or only the splatter at a strong signal's side. */
function seek(list) {
  const { mode, hz } = settings.get(), { active, view } = messages.chat.get(), partner = messages.partnerAt({ mode, hz }), mine = s => s.call && (s.call === view || s.call === partner);
  if (active && !found) found = heardAt(list, hz);
  if (active && (found || partner)) return;
  const s = list.filter(s => s.on && s.mode === mode && within(s.hz) && Math.abs(s.hz - hz) >= 3 && (!found || mine(s) || Math.abs(s.hz - hz) < 15)).sort((a, b) => Math.abs(a.hz - hz) - Math.abs(b.hz - hz))[0];
  if (s) { shift(s.hz); tune(); }
}
export function setAfc(afc) { settings.set({ afc }); home(); }
export const setReach = reach => { settings.set({ reach }); home(); };
/** How much of the band the waterfall shows, in hertz. */
export function setSpan(span) { settings.set({ span }); const { mode, hz } = settings.get(); if (clamp(hz) !== hz) select(mode, hz); publish(); }
/** Tunes to a labelled signal: opens the chat if there is one with that station, or listens in. */
export function pick(s) { select(s.mode, s.hz); messages.open(!rx.get().source.startsWith('practice:') && messages.chat.get().chats.some(c => c.call === s.call) ? s.call : messages.HEARD); }
/** Tunes to a spot on the waterfall, in whichever mode is being used there. */
export async function pickAt(hz) {
  const s = signals.size && [...signals.values()].filter(s => Math.abs(s.hz - hz) < Math.max(20, MODES[s.mode].width / 2)).sort((a, b) => Math.abs(a.hz - hz) - Math.abs(b.hz - hz))[0];
  if (s) return pick(s);
  const id = ++asked, { mode } = settings.get();
  select(mode, snap(hz, mode)); messages.follow({ mode, hz: settings.get().hz }); rx.set({ checking: true });
  const got = await new Promise(done => { answers.set(id, done); scanner.postMessage({ ask: id, identify: hz }); });
  if (id !== asked) return;
  rx.set({ checking: false });
  if (got.mode && (modeName(got.mode) !== mode || Math.abs(got.hz - settings.get().hz) > 6)) { select(modeName(got.mode), got.hz); messages.follow({ mode: modeName(got.mode), hz: settings.get().hz }); }
}

/** While sending, stop reading: the radio's monitor would play HFchat's own signal back to it. */
export function deafen(on) {
  if (on) { messages.finish(); deafSince = Date.now(); }
  else if (deafSince) { for (const s of signals.values()) s.last += Date.now() - deafSince; deafSince = 0; }
  decoder.postMessage({ deaf: on, forget: true }); scanner.postMessage({ deaf: on });
  if (!on) { zeroSince = performance.now(); messages.forget(); tune(); }
}

// ---- Sound in. sinkId "none" means this part never opens a sound output; sending has its own (transmit.js).
let ctx = null, node = null, stream = null, analyser = null, tap = null, starting = 0;
async function graph() {
  if (ctx) return;
  const c = new AudioContext({ sampleRate: RATE, sinkId: { type: 'none' } });
  await c.audioWorklet.addModule('./tap.js');
  if (ctx) return c.close();
  ctx = c; tap = new AudioWorkletNode(ctx, 'tap', { channelCount: 1, channelCountMode: 'explicit' });
  const a = new MessageChannel(), b = new MessageChannel();
  tap.port.postMessage([a.port1, b.port1], [a.port1, b.port1]);
  decoder.postMessage({ port: a.port2 }, [a.port2]); scanner.postMessage({ port: b.port2 }, [b.port2]);
  tap.connect(ctx.destination);
  analyser = new AnalyserNode(ctx, { fftSize: FFT, smoothingTimeConstant: 0 });
}
function halt() {
  if (node) { node.onended = null; node.disconnect(); node.stop?.(); }
  stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
  node = stream = null; listening = ''; rx.set({ level: 0, steady: 0, listening: false });
}
export async function listen(id = rx.get().source) {
  const turn = ++starting; rx.set({ source: id });
  if (!PRACTICE[id]) { const d = rx.get().inputs.find(d => d.id === id); settings.set({ source: id, label: d?.label ?? '' }); }
  halt(); messages.finish(); messages.forget(); zeroSince = performance.now(); loudUntil = 0;
  decoder.postMessage({ forget: true }); rescan();
  if (!id) return note("Choose your radio's sound input in Setup", true);
  note('Starting');
  try {
    await graph();
    if (PRACTICE[id]) {
      const [mode, , file, hz] = PRACTICE[id];
      const wav = await ctx.decodeAudioData(await (await fetch('./practice/' + file)).arrayBuffer());
      if (turn !== starting) return;
      select(mode, hz); messages.open(messages.HEARD);
      node = new AudioBufferSourceNode(ctx, { buffer: wav });
      node.onended = () => { listening = ''; rx.set({ level: 0, listening: false }); note('The practice recording has finished'); messages.finish(); };
      listening = 'Playing a practice recording';
    } else {
      const got = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (turn !== starting) return got.getTracks().forEach(t => t.stop());
      stream = got;
      stream.getTracks()[0].onended = () => { halt(); note('The sound input was disconnected. HFchat will carry on when it returns.', true); };
      node = new MediaStreamAudioSourceNode(ctx, { mediaStream: stream });
      listening = 'Listening';
    }
    node.connect(tap); node.connect(analyser); node.start?.();
    await ctx.resume();
    rx.set({ listening: true }); note(listening);
  } catch (e) {
    if (turn !== starting) return;
    halt();
    note(e.name === 'NotAllowedError' ? 'Your computer blocked the sound input. On Windows, open Settings > Privacy & security > Microphone, and allow desktop apps.'
      : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? "That sound input isn't connected"
      : e.name === 'NotReadableError' ? "Another app has taken over that sound input, or it isn't working. Close other radio apps and choose it again."
      : `The sound input couldn't start (${e.message}).`, true);
  }
}
async function findInputs() {
  // Windows lists its default input twice more under other names; those would follow the wrong device.
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && !['default', 'communications', ''].includes(d.deviceId)).map((d, i) => ({ id: d.deviceId, label: d.label || `Input ${i + 1}` }));
  const s = settings.get(), codecs = all.filter(d => /usb audio\s*codec/i.test(d.label));
  const mine = all.find(d => d.id === s.source) ?? all.find(d => s.label && d.label === s.label) ?? (!s.source && codecs.length === 1 ? codecs[0] : null);
  rx.set({ inputs: all, source: PRACTICE[rx.get().source] ? rx.get().source : mine?.id ?? '' });
}

// ---- Waterfall
// Mantine's blue, from the background up to the strongest signal. In light mode the background is navy.
const DARK = [[0, 20, 20, 20], [.3, 24, 58, 95], [.55, 34, 139, 230], [.8, 116, 192, 252], [1, 255, 255, 255]], LIGHT = [[0, 27, 51, 80], [.3, 37, 82, 127], [.55, 63, 160, 243], [.8, 181, 223, 255], [1, 255, 255, 255]];
// The 8-bit look has six flat colours, in blocks of 4 by 4.
const FLAT = dark => [...(dark ? ['#000000', '#101040'] : ['#1b3350', '#20508c']), '#0058d8', '#3cbcfc', '#f8b800', '#fcfcfc'], LEVELS = [90, 120, 155, 190, 225, 256];
const flat = list => { const rgb = list.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))); return Array.from({ length: 256 }, (_, i) => rgb[LEVELS.findIndex(l => i < l)]); };
const ramp = STOPS => Array.from({ length: 256 }, (_, i) => { const x = i / 255, k = Math.max(1, STOPS.findIndex(s => s[0] >= x)), a = STOPS[k - 1], b = STOPS[k], t = (x - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(c => a[c] + (b[c] - a[c]) * t); });
let db = null, floor = null; const power = new Float32Array(1400);
/** Draws the waterfall on a canvas until the returned function is called. */
export function paint(cv, dark, retro = false, span = 3000) {
  const shades = retro ? flat(FLAT(dark)) : ramp(dark ? DARK : LIGHT), B = retro ? 4 : 1, seen = new Float32Array(cv.width / B); let turn = 0;
  const g = cv.getContext('2d', { alpha: false }), W = cv.width, per = span / HZ / W, line = g.createImageData(W, B);
  g.fillStyle = dark ? (retro ? '#000' : '#141414') : '#1b3350'; g.fillRect(0, 0, W, cv.height);
  const timer = setInterval(() => {
    if (!node || !analyser || deafSince) return;               // while sending, the radio gives no picture of the band
    db ??= new Float32Array(analyser.frequencyBinCount); analyser.getFloatFrequencyData(db);
    if (!Number.isFinite(db[200])) return;
    const mid = Float32Array.from(db.subarray(100, 950)).sort()[425];
    floor = floor === null || Math.abs(mid - floor) > 15 ? mid : floor + (mid - floor) * .05;
    for (let i = 0; i < 1400; i++) power[i] += (10 ** (db[i] / 10) - power[i]) * .15;
    const gain = 4 + (settings.get().gain ?? 0);
    for (let x = 0; x < W; x++) { let v = -999; for (let i = Math.floor(x * per); i < Math.max((x + 1) * per, Math.floor(x * per) + 1); i++) v = Math.max(v, db[i]); seen[x / B | 0] = Math.max(seen[x / B | 0], Math.min(255, (v - floor + gain) * 6.5)); }
    if (++turn % B) return;
    for (let i = 0; i < W * B; i++) { line.data.set(shades[seen[i % W / B | 0] | 0], i * 4); line.data[i * 4 + 3] = 255; }
    seen.fill(0); g.drawImage(cv, 0, 0, W, cv.height - B, 0, B, W, cv.height - B); g.putImageData(line, 0, 0);
  }, 125);
  return () => clearInterval(timer);
}
// PSK is narrow, so a click settles on the middle of the nearest signal.
function snap(hz, mode) {
  if (!mode.startsWith('PSK')) return hz;
  const w = MODES[mode].width;
  for (let n = 0; n < 4; n++) {
    const a = Math.max(1, Math.round((hz - w) / HZ)), b = Math.min(1398, Math.round((hz + w) / HZ)), base = Math.min(...power.subarray(a, b + 1)) * 4;
    let sum = 0, at = 0;
    for (let i = a; i <= b; i++) { const p = Math.max(0, power[i] - base); sum += p; at += p * i * HZ; }
    if (!sum) return hz;
    hz = at / sum;
  }
  return hz;
}

// ---- Radio
radio.onChange(rig => {
  const old = rx.get().rig; rx.set({ rig });
  if (rig.freq !== old.freq && old.freq !== null) { decoder.postMessage({ forget: true }); messages.finish(); messages.forget(); if (!PRACTICE[rx.get().source]) rescan(); }
});
let alc = [];
radio.onMeters(m => { alc = m.alc === null ? [] : [...alc, m.alc].slice(-4); rx.set({ meters: { swr: m.swr, alc: alc.length ? Math.max(...alc) : null } }); });   // the highest ALC of the last moments, as it jumps about
export const clearMeters = () => { alc = []; rx.set({ meters: null }); };
const FLRIG = 4;                                               // Hamlib's number for it
/** Connects as chosen in Setup: through HFchat's own rigctld, to the radio or to Flrig, or through one that another program runs. */
export function connectRadio() { const { host, port, rigBy, radio: r, flrig: f } = settings.get(); rigBy === 'flrig' ? radio.run({ model: FLRIG, link: 'network', device: `${f.host}:${f.port}`, ptt: 'RIG', port: Number(r.port) }) : rigBy === 'hfchat' ? radio.run({ ...r, port: Number(r.port) }) : radio.connect(host, port); }
messages.setWhere(() => { const p = !!PRACTICE[rx.get().source], { freq, band } = rx.get().rig; return { practice: p, freq: p ? null : freq, band: p ? null : band }; });
/** Moves the radio to where people using this mode meet on this band. */
export async function goTo(mode, band) {
  const freq = callingHz(mode, band); if (!freq) throw new Error(`There's no usual ${mode} frequency on ${band}`);
  rx.set({ tuning: true });
  const from = rx.get().rig.freq;
  try { await ask('tune', freq, 'PKTUSB'); select(mode, 1500); if (Math.abs(freq - from) < 20000) messages.follow({ mode, hz: 1500, freq }); } finally { rx.set({ tuning: false }); }
}

// A spot is a few hertz off, and may not say which size of a mode it was. Once the scanner finds the signal, the decoder goes to it.
let aim = null;
function settle(list) {
  if (!aim) return; const { mode, hz } = settings.get(); if (Date.now() > aim.until || mode !== aim.mode || hz !== aim.hz) { aim = null; return; }
  const off = s => Math.abs(s.hz - aim.hz), s = list.filter(s => s.on && (s.call === aim.base ? off(s) < 200 : familyOf(s.mode) === aim.family && off(s) < 60)).sort((a, b) => (b.call === aim.base) - (a.call === aim.base) || off(a) - off(b))[0]; if (!s) return;
  aim = null; if (s.mode !== mode || off(s) > 3) select(s.mode, s.hz);
}
/** Moves the radio to a station that others have spotted, and listens there. */
export async function goToSpot(spot) {
  const { rig } = rx.get(), { dial, hz } = aimAt(spot, rig); if (rig.status !== 'connected') throw new Error("The radio isn't connected");
  if (dial !== rig.freq) { rx.set({ tuning: true }); try { await ask('tune', dial, 'PKTUSB'); } finally { rx.set({ tuning: false }); } }
  select(spot.mode, hz); aim = { mode: spot.mode, hz: settings.get().hz, base: spot.base, family: spot.family, until: Date.now() + 120000 };
}

/** Goes back to where an earlier message was: its frequency, if the radio is connected, and its mode. */
export async function backTo({ freq, mode, hz }) {
  if (freq && rx.get().rig.status === 'connected') { rx.set({ tuning: true }); try { await ask('tune', freq, 'PKTUSB'); } finally { rx.set({ tuning: false }); } }
  select(mode, hz || 1500);
}

let read = true; const reading = () => { const on = settings.get().rxid !== 'off'; if (on !== read) scanner.postMessage({ rsid: read = on }); };
export async function start() {
  connectRadio(); messages.refresh();
  await Promise.all([...ready, findInputs()]);
  setSquelch(settings.get().squelch); tune(); listen(); settings.watch(reading); reading();
  navigator.mediaDevices.ondevicechange = async () => { const on = stream?.active; await findInputs(); const { source } = rx.get(); if (!on && source && !PRACTICE[source]) listen(source); };
}
