// Sending. A message is made into sound first, so its length is known before the radio is put on transmit; the main process
// and a separate program enforce that length as a time limit. The sound stops the moment anything goes wrong.
import * as messages from './messages.js';
import { MODES, engineName } from './modes.js';
import { PRACTICE, deafen, rx } from './receiver.js';
import { ask, createStore, settings } from './store.js';
import { txProblem } from '../../rig/bands.js';

export const tx = createStore({ outputs: [], phase: 'idle', to: null, seconds: 0, since: 0, problem: '', stuck: false });   // phase: idle, starting, on, stopping
const set = tx.set, clean = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/\s+/g, ' ').trim().replace(/[^\x20-\x7e]/g, '?');

/** The message as it goes out: who it's for, who it's from, and "k" for "your turn". Text that already signs itself is left alone. */
export function frame(text, to, mine) {
  text = clean(text); if (!text) return '';
  if (new RegExp(`(^|\\s)DE\\s+${mine}(\\s|$)`, 'i').test(text)) return text;
  return to ? `${to} de ${mine} ${text} k` : `${text} de ${mine} k`;
}
export const cq = mine => `CQ CQ CQ de ${mine} ${mine} ${mine} pse k`;

const worker = new Worker('./sender.js', { type: 'module' }), waiting = new Map(); let asked = 0;
const ready = new Promise(done => { worker.onmessage = ({ data }) => { if (data.ready) return done(); waiting.get(data.id)?.(data); waiting.delete(data.id); }; });
async function make(mode, hz, text, only) { await ready; const id = ++asked; return new Promise(done => { waiting.set(id, done); worker.postMessage({ id, mode: mode === 'Test' ? mode : engineName(mode), hz, text, only }); }); }
/** How long a message takes to send, in seconds; 0 if this mode can't be sent. */
export const measure = async (mode, text) => (text ? (await make(mode, 1500, text, true)).seconds : 0);

export async function findOutputs() {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput' && !['default', 'communications', ''].includes(d.deviceId)).map((d, i) => ({ id: d.deviceId, label: d.label || `Output ${i + 1}` }));
  const s = settings.get(), mine = all.find(d => d.id === s.output) ?? all.find(d => s.outputLabel && d.label === s.outputLabel);
  if (mine && mine.id !== s.output) settings.set({ output: mine.id });
  set({ outputs: all });
}
/** Why sending isn't possible just now, or ''. `setup` is true if Settings can fix it. */
export function blocked(s, r, t) {
  if (!s.sendOn) return { why: 'Sending is turned off', setup: 'transmit' };
  if (!s.call) return { why: 'Set your callsign to send', setup: 'station' };
  if (!t.outputs.some(d => d.id === s.output)) return { why: s.output ? "The sound output to the radio isn't connected" : 'Choose the sound output to the radio', setup: 'transmit' };
  if (s.mode === 'JTTY') return { why: 'Ragchew can read JTTY but not send it yet' };
  if (PRACTICE[r.source]) return { why: 'Choose your radio as the sound input to send', setup: 'radio' };
  const why = txProblem(r.rig, s.hz, MODES[s.mode].width); return why ? { why } : null;
}

let now = null;        // the transmission under way: { ctx, gain, stop(why), over }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run(mode, hz, width, text, to) {
  if (now || tx.get().phase !== 'idle') throw new Error('Ragchew is already sending');
  const s = settings.get(); if (!s.sendOn) throw new Error('Sending is turned off in Settings');
  const me = now = { why: '', cut: false }; let finished; const over = new Promise(done => { finished = done; });
  me.stop = (why, bad) => { if (me.cut) return; me.cut = true; me.why = why; me.bad = bad; if (me.gain) me.gain.gain.setTargetAtTime(0, me.ctx.currentTime, .003); set({ phase: 'stopping' }); if (me.asked) ask('unkey', why).catch(() => {}); finished(); };
  set({ phase: 'starting', to, problem: '', stuck: false, seconds: 0 }); let beat = 0, played = 0, keyed = false;
  try {
    const { sound, seconds } = await make(mode, hz, text);
    if (!sound) throw new Error(`Ragchew can't send ${mode}`);
    if (mode !== 'Test' && seconds > s.limit) throw new Error(`That would take ${clock(seconds)}, and your limit is ${clock(s.limit)}. Send it in shorter parts, or in a faster mode.`);
    const ctx = me.ctx = new AudioContext({ sampleRate: 48000, sinkId: s.output, latencyHint: 'balanced' });
    const buffer = new AudioBuffer({ length: sound.length, numberOfChannels: 1, sampleRate: 48000 }); buffer.copyToChannel(sound, 0);
    const node = new AudioBufferSourceNode(ctx, { buffer }); me.gain = new GainNode(ctx, { gain: (settings.get().drive / 100) ** 2 }); node.connect(me.gain).connect(ctx.destination);
    await Promise.race([ctx.resume(), sleep(3000)]);
    if (ctx.state !== 'running' || ctx.sinkId !== s.output) throw new Error("The sound output to the radio couldn't be opened");
    if (me.cut) throw new Error(me.why);
    deafen(true); me.deaf = true; me.asked = true;
    await ask('key', { hz, width, seconds: seconds + 4 }); keyed = true;
    if (!me.cut) {
      await sleep(80);                                                      // let the radio change over
      const from = ctx.currentTime; let last = from, still = 0;
      node.onended = () => { if (!me.cut) { played = seconds; finished(); } }; ctx.onstatechange = () => { if (ctx.state !== 'running') me.stop('The sound output stopped', true); };
      if (!me.cut) { node.start(); set({ phase: 'on', seconds, since: Date.now() }); }
      beat = setInterval(() => {
        still = ctx.currentTime > last ? 0 : still + 1; last = ctx.currentTime; played = Math.min(seconds, last - from);
        if (still > 3) me.stop('The sound output stopped', true); else ask('beat').catch(() => {});
      }, 500);
      await over;
      if (!me.cut) { await sleep(120 + (ctx.outputLatency || 0) * 1000); if (!me.cut) { me.cut = true; set({ phase: 'stopping' }); await ask('unkey', 'Finished').catch(() => {}); } }
    }
    return { played, seconds, why: me.why, bad: me.bad };
  } catch (e) { if (me.why && !me.bad) return { played: 0, seconds: 1, why: me.why }; throw e; }
  finally {
    clearInterval(beat); if (me.asked && !keyed) ask('unkey').catch(() => {});
    if (keyed) await released;                                              // wait for the radio to be back on receive
    me.ctx?.close().catch(() => {}); if (me.deaf) { await sleep(300); deafen(false); }
    now = null; set({ phase: 'idle', to: null });
  }
}
export const clock = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

let release, released = new Promise(() => {});
sending.onChange(m => {
  if (m.on) released = new Promise(done => { release = done; });
  if (m.on === false) now?.stop(m.why, !['Finished', 'Stopped'].includes(m.why));
  if (m.stuck) set({ stuck: true });
  if (m.off) { set({ stuck: false }); release?.(); }
});
export const stop = () => now?.stop('Stopped');
export const setDrive = drive => { settings.set({ drive }); if (now?.gain && !now.cut) now.gain.gain.setTargetAtTime((drive / 100) ** 2, now.ctx.currentTime, .02); };

/** Sends a message and saves what went out. Resolves true if all of it did. */
export async function send(text, to) {
  const { mode, hz, call } = settings.get(), full = frame(text, to, call), t = Date.now(); if (!full) return false;
  try {
    const r = await run(mode, hz, MODES[mode].width, full, to), all = r.played >= r.seconds;
    // Roughly what was heard, if it was cut short.
    if (r.played > 0) await messages.sent({ t, text: all ? full : `${full.slice(0, Math.floor(full.length * r.played / r.seconds))}… (stopped)`, call: to, mode, hz });
    if (r.bad) set({ problem: `${r.why}. The message was cut short.` });
    return all;
  } catch (e) { set({ problem: e.message }); return false; }
}
export async function sendTest() { try { const r = await run('Test', 1500, 31, `test de ${settings.get().call}`, null); if (r.bad) set({ problem: r.why }); } catch (e) { set({ problem: e.message }); } }

window.addEventListener('keydown', e => { if (e.key === 'Escape' && now) { e.preventDefault(); e.stopPropagation(); stop(); } }, true);
findOutputs(); navigator.mediaDevices.addEventListener('devicechange', findOutputs);
