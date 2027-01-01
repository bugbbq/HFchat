// Sending. A message is made into sound first, so its length is known before the radio is put on transmit; the main process
// and a separate program enforce that length as a time limit. The sound stops the moment anything goes wrong. More can be
// typed while it goes out: the sound not yet played is replaced, and the time allowed grows, up to the operator's limit.
import * as messages from './messages.js';
import { MODES, engineName } from './modes.js';
import { PRACTICE, clearMeters, deafen, rx } from './receiver.js';
import { WIDTH, announces } from './rsid.js';
import { ask, createStore, settings } from './store.js';
import { compose, signs } from './wording.js';
import { txProblem } from '../../rig/bands.js';

/**
 * phase: idle, starting, on or stopping. While a message goes out: `chat` is the chat it belongs to, `typed` the text in its box,
 * `sent` how many letters of that are out, `fixed` how many can't be changed any more, `left` the seconds to go, `closed` true
 * once it is too late to add more, `from` the button it was started with, `out` all letters sent so far, callsigns included, and `full` true if what was typed last would pass the time limit.
 */
const IDLE = { phase: 'idle', to: null, chat: null, typed: '', sent: 0, fixed: 0, left: 0, closed: false, full: false, from: '', bare: false, tail: 'k', canned: 0, out: 0 };
export const tx = createStore({ ...IDLE, outputs: [], problem: '', stuck: false });
const set = tx.set;

function sender() {
  const worker = new Worker('./sender.js', { type: 'module' }), waiting = new Map(); let asked = 0;
  const ready = new Promise(done => { worker.onmessage = ({ data }) => { if (data.ready) return done(); waiting.get(data.id)?.(data); waiting.delete(data.id); }; });
  return { ask: async m => { await ready; const id = ++asked; return new Promise(done => { waiting.set(id, done); worker.postMessage({ ...m, id }); }); }, keep: () => worker.postMessage({ keep: true }) };
}
const voice = sender(), ruler = sender();                                   // one for the message going out, one only for measuring others
/** How long a message takes to send, in seconds; 0 if this mode can't be sent. */
export const measure = async (mode, text) => (text ? (await ruler.ask({ mode: engineName(mode), hz: 1500, text, only: true, rsid: announces(settings.get().txid, mode, text) })).seconds : 0);

export async function findOutputs() {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput' && !['default', 'communications', ''].includes(d.deviceId)).map((d, i) => ({ id: d.deviceId, label: d.label || `Output ${i + 1}` }));
  const s = settings.get(), mine = all.find(d => d.id === s.output) ?? all.find(d => s.outputLabel && d.label === s.outputLabel);
  if (mine && mine.id !== s.output) settings.set({ output: mine.id });
  set({ outputs: all });
}
/** Why sending isn't possible just now, or ''. `setup` is true if Setup can fix it. */
export function blocked(s, r, t) {
  if (!s.sendOn) return { why: 'Sending is turned off', setup: 'transmit' };
  if (!s.call) return { why: 'Set your callsign to send', setup: 'station' };
  if (!t.outputs.some(d => d.id === s.output)) return { why: s.output ? "The sound output to the radio isn't connected" : 'Choose the sound output to the radio', setup: 'transmit' };
  if (PRACTICE[r.source]) return { why: 'Choose your radio as the sound input to send', setup: 'radio' };
  const why = txProblem(r.rig, s.hz, MODES[s.mode].width); return why ? { why } : null;
}

let now = null;        // the transmission under way
const sleep = ms => new Promise(r => setTimeout(r, ms)), RATE = 48000, AHEAD = .4 * RATE;   // text can change up to 0.4 s before it is heard
const count = (starts, at) => { let a = 0, b = starts.length; while (a < b) { const m = (a + b) >> 1; if (starts[m] <= at) a = m + 1; else b = m; } return a; };   // letters begun by then
// How much of the typed text the first n letters sent cover.
const typedBy = (me, n) => { if (!me.at) return 0; for (let i = Math.min(n, me.at.length) - 1; i >= 0; i--) if (me.at[i] >= 0) return me.at[i] === Infinity ? me.typed.length : me.at[i] + 1; return 0; };

function progress(me) {
  const heard = Math.max(0, me.pos - (me.ctx.outputLatency || 0) * RATE), was = tx.get(), n = count(me.starts, heard), next = { out: n, sent: typedBy(me, n), fixed: typedBy(me, count(me.starts, me.pos + AHEAD)), left: Math.max(0, Math.ceil(me.seconds - heard / RATE)) };
  if (me.at && me.at[count(me.starts, me.pos + AHEAD) - 1] === Infinity) next.closed = true;
  if (Object.keys(next).some(k => next[k] !== was[k])) set(next);
}
/** Brings the sound still to come in line with what is in the box. One change at a time; the last one typed wins. */
async function follow(me) {
  if (me.busy || !me.at) return; me.busy = true;
  try {
    while (now === me && !me.cut && tx.get().phase === 'on' && !tx.get().closed) {
      const typed = tx.get().typed; if (typed === me.typed || typed === me.refused) break;
      const { text, at } = me.compose(typed); me.refused = typed;             // unless it works out below
      if (text === me.text) { Object.assign(me, { typed, at, refused: null }); set({ full: false }); continue; }
      const from = Math.round(me.pos + AHEAD), r = await voice.ask({ change: from, text });
      if (now !== me || me.cut) break;
      if (!r.sound) { if (text.length > me.text.length && typed.startsWith(me.typed)) set({ closed: true }); continue; }
      if (r.seconds > me.limit) { set({ full: true }); continue; }
      await ask('extend', r.seconds + 4);                                    // the longer time first, then the longer sound
      const late = await new Promise(done => { me.answer = done; me.player.port.postMessage({ sound: r.sound, from }, [r.sound.buffer]); });
      if (late) { set({ closed: true }); break; }
      voice.keep(); Object.assign(me, { typed, text, at, starts: r.starts, seconds: r.seconds, refused: null }); set({ full: false }); progress(me);
    }
  } catch { set({ closed: true }); } finally { me.busy = false; }
}
/** What the operator has in the box while their message goes out. Letters already sent can't be changed. */
export function type(typed) {
  const t = tx.get(); if (t.phase === 'idle' || !typed.startsWith(t.typed.slice(0, t.fixed))) return;
  set({ typed, full: false }); if (now) follow(now);
}

// A steady tone, as strong as a message ever gets, with soft edges.
function tone(hz, seconds) {
  const n = seconds * RATE, edge = RATE / 50, sound = new Float32Array(n); for (let i = 0; i < n; i++) sound[i] = .9 * Math.min(1, i / edge, (n - 1 - i) / edge) * Math.sin(2 * Math.PI * hz * i / RATE);
  return { sound, seconds, starts: new Int32Array(0) };
}
async function run(mode, hz, width, message, more) {
  if (now || tx.get().phase !== 'idle') throw new Error('HFchat is already sending');
  const s = settings.get(); if (!s.sendOn) throw new Error('Sending is turned off in Setup');
  const me = now = { why: '', cut: false, pos: 0, limit: s.limit, ...message }; let finished; const over = new Promise(done => { finished = done; });
  me.stop = (why, bad) => { if (me.cut) return; me.cut = true; me.why = why; me.bad = bad; if (me.gain) me.gain.gain.setTargetAtTime(0, me.ctx.currentTime, .003); set({ phase: 'stopping' }); if (me.asked) ask('unkey', why).catch(() => {}); finished(); };
  set({ ...IDLE, phase: 'starting', problem: '', stuck: false, ...more }); let beat = 0, keyed = false; clearMeters();
  try {
    const { sound, seconds, starts } = mode === 'Tune' ? tone(hz, Math.min(60, s.limit)) : await voice.ask({ mode: mode === 'Test' ? mode : engineName(mode), hz, text: me.text, rsid: me.rsid });
    if (!sound) throw new Error(`HFchat can't send ${mode}`);
    if (mode !== 'Test' && mode !== 'Tune' && seconds > s.limit) throw new Error(`That would take ${clock(seconds)}, and your limit is ${clock(s.limit)}. Send it in shorter parts, or in a faster mode.`);
    Object.assign(me, { seconds, starts, total: sound.length });
    const ctx = me.ctx = new AudioContext({ sampleRate: RATE, sinkId: s.output, latencyHint: 'balanced' });
    await ctx.audioWorklet.addModule('./player.js');
    const node = me.player = new AudioWorkletNode(ctx, 'player', { numberOfInputs: 0, outputChannelCount: [1] }); me.gain = new GainNode(ctx, { gain: (settings.get().drive / 100) ** 2 }); node.connect(me.gain).connect(ctx.destination);
    node.port.onmessage = ({ data }) => { if ('late' in data) return me.answer?.(data.late); me.pos = data.at; progress(me); if (data.done && !me.cut) { me.done = true; finished(); } };
    node.onprocessorerror = () => me.stop('The sound output stopped', true);
    node.port.postMessage({ sound }, [sound.buffer]);
    await Promise.race([ctx.resume(), sleep(3000)]);
    if (ctx.state !== 'running' || ctx.sinkId !== s.output) throw new Error("The sound output to the radio couldn't be opened");
    if (me.cut) throw new Error(me.why);
    deafen(true); me.deaf = true; me.asked = true;
    await ask('key', { hz, width, seconds: seconds + 4, longest: mode === 'Test' || mode === 'Tune' ? undefined : s.limit + 4 }); keyed = true;
    if (!me.cut) {
      await sleep(80);                                                      // let the radio change over
      let last = ctx.currentTime, still = 0;
      ctx.onstatechange = () => { if (ctx.state !== 'running') me.stop('The sound output stopped', true); };
      if (!me.cut) { node.port.postMessage({ play: true }); set({ phase: 'on', left: Math.ceil(seconds) }); follow(me); }
      beat = setInterval(() => {
        still = ctx.currentTime > last ? 0 : still + 1; last = ctx.currentTime;
        if (still > 3) me.stop('The sound output stopped', true); else ask('beat').catch(() => {});
      }, 500);
      await over;
      if (!me.cut) { await sleep(120 + (ctx.outputLatency || 0) * 1000); if (!me.cut) { me.cut = true; set({ phase: 'stopping' }); await ask('unkey', 'Finished').catch(() => {}); } }
    }
    return me;
  } catch (e) { if (me.why && !me.bad) return Object.assign(me, { done: false }); e.typed = tx.get().typed; throw e; }
  finally {
    clearInterval(beat); if (me.asked && !keyed) ask('unkey').catch(() => {});
    if (keyed) await released;                                              // wait for the radio to be back on receive
    me.player?.port.postMessage({ stop: true }); me.ctx?.close().catch(() => {}); if (me.deaf) { await sleep(300); deafen(false); }
    now = null; me.left = tx.get().typed; set(IDLE);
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
export const setDrive = drive => { const { driveByBand, drives, mode } = settings.get(), band = rx.get().rig.band; settings.set({ drive, drives: driveByBand && band ? { ...drives, [band]: drive, [`${band} ${mode}`]: drive } : drives }); if (now?.gain && !now.cut) now.gain.gain.setTargetAtTime((drive / 100) ** 2, now.ctx.currentTime, .02); };

/** Whether each mode on each band keeps a sound level of its own. The one in use starts with the present level. */
export const setDriveByBand = driveByBand => { settings.set({ driveByBand }); if (driveByBand) setDrive(settings.get().drive); };
let driveAt = null;
/** Goes to the saved level after a change of band or mode: the one for both, or else the last one used on that band. Without either, the level stays. */
function bandDrive() {
  const band = rx.get().rig.band, { driveByBand, drives, drive, mode } = settings.get(), at = `${band} ${mode}`; if (!band || at === driveAt) return; driveAt = at;
  const saved = drives[at] ?? drives[band]; if (driveByBand && saved && saved !== drive) settings.set({ drive: saved });
}
rx.watch(() => bandDrive()); settings.watch(() => bandDrive()); bandDrive();

/**
 * Sends what was typed, and saves what went out. Resolves with the text that should stay in the box: '' if all of it was sent.
 * `chat` names the box, so more can be typed there meanwhile; `from` names the button. `tail` is how it ends, unless it ends itself. `canned`: a macro or CQ, sent just as it is, without callsigns around it, and not put back in the box.
 */
export async function send(typed, to, chat, canned = false, from = 'send', tail = 'k') {
  const { mode, hz, call: mine } = settings.get(), t = Date.now(), bare = canned || signs(typed, mine), words = v => compose(v, { to, mine, mode, bare, tail }), first = words(typed); if (!first.text) return typed;
  try {
    const rsid = announces(settings.get().txid, mode, first.text), r = await run(mode, hz, Math.max(MODES[mode].width, rsid ? WIDTH : 0), { ...first, rsid, typed, compose: words }, { to, chat, typed, from, bare, tail, canned: canned ? typed.length : 0 });
    const n = r.done ? r.text.length : r.starts && r.pos ? count(r.starts, r.pos) : 0;
    if (n) await messages.sent({ t, text: r.done ? r.text : `${r.text.slice(0, n)}… (stopped)`, call: to, mode, hz });
    if (r.bad) set({ problem: `${r.why}. The message was cut short.` });
    // Whatever didn't go out stays in the box.
    return r.left.slice(Math.max(canned ? typed.length : 0, r.done ? r.typed.length : typedBy(r, n))).replace(/^\s+/, '');
  } catch (e) { set({ problem: e.message }); const left = e.typed || typed; return canned ? left.slice(typed.length).trimStart() : left; }
}
/** Sends a tone where the next message would go, for setting the sound level, until Stop, a minute, or the time limit. */
export async function tune() { try { const r = await run('Tune', settings.get().hz, 31, { text: '' }, { chat: 'tune', from: 'tune' }); if (r.bad) set({ problem: r.why }); } catch (e) { set({ problem: e.message }); } }
export async function sendTest() { try { const r = await run('Test', 1500, 31, { text: `test de ${settings.get().call}` }, { chat: 'test', from: 'test' }); if (r.bad) set({ problem: r.why }); } catch (e) { set({ problem: e.message }); } }

window.addEventListener('keydown', e => { if (e.key === 'Escape' && now) { e.preventDefault(); e.stopPropagation(); stop(); } }, true);
findOutputs(); navigator.mediaDevices.addEventListener('devicechange', findOutputs);
