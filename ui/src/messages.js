// Turns the stream of decoded text into saved messages, and holds what the chat screens show.
import { turns, whose } from './calls.js';
import { MODES } from './modes.js';
import { ask, createStore, settings } from './store.js';

export const HEARD = '*';
export const chat = createStore({ view: HEARD, chats: [], thread: [], heard: [], contacts: [], practice: [], live: null, active: false, words: '', hits: null, problem: '' });
let where = () => ({ freq: null, band: null, practice: false });
export const setWhere = fn => { where = fn; };

const near = (a, b) => a.mode === b.mode && Math.abs(a.hz - b.hz) < 40;
let live = null, active = false, idleSince = 0, lastText = 0, ends = [], lastCall = null, saveTimer = 0, loading = 0;
const show = () => chat.set({ live: live && { ...live }, active });
const sort = (m, final) => { const w = whose(m.text, { mine: settings.get().call || null, known: chat.get().chats.map(c => c.call), final }); m.call = w.call; m.me = w.me; m.guess = w.guess; };

function store(m) {
  if (m.practice) return Promise.resolve();
  m.unread = !!m.call && !m.me && !(chat.get().view === m.call && document.hasFocus());
  const { id, t, call, me, text, guess, unread, freq, band, mode, hz } = m;
  return ask('save', { id, t, call, me, text, guess, unread, freq, band, mode, hz }).catch(e => chat.set({ problem: `This message couldn't be saved (${e.message}).` }));
}
export async function refresh() {
  const turn = ++loading, { view, words } = chat.get();
  const [chats, heard, contacts, thread, hits] = await Promise.all([ask('chats'), ask('heard'), ask('contacts'), view === HEARD ? [] : ask('thread', view).then(r => r.messages), words.trim() ? ask('find', words.trim()) : null]);
  if (turn === loading) chat.set({ chats, heard, contacts, thread, hits });
}
export function open(view) {
  chat.set({ view, thread: [] });
  if (view !== HEARD) ask('seen', view).then(refresh); else refresh();
}
export const search = words => { chat.set({ words }); refresh(); };

export async function finish() {
  clearTimeout(saveTimer); saveTimer = 0;
  const m = live; live = null;
  if (!m) return;
  const fresh = e => performance.now() - e.at < 180000;
  ends = ends.filter(e => !near(e, m) && fresh(e));
  const before = lastCall && near(lastCall, m) && lastCall.freq === m.freq && fresh(lastCall) ? lastCall.call : null;
  ends.push({ mode: m.mode, hz: m.hz, at: lastText });
  const parts = turns(m.text).map((text, i) => ({ ...m, id: i ? crypto.randomUUID() : m.id, t: m.t + i, text })), practice = [];
  for (const p of parts) {
    sort(p, true);
    if (!p.call && !p.me && p.text.replace(/\s/g, '').length < 3) { if (!p.practice) await ask('remove', p.id); continue; }   // a click, not a message
    if (!p.call && !p.me) p.guess ??= before;
    if (p.call && !p.me) lastCall = { mode: p.mode, hz: p.hz, freq: p.freq, call: p.call, at: performance.now() };
    if (p.practice) practice.push(p); else await store(p);
  }
  chat.set({ practice: [...chat.get().practice, ...practice] });
  await refresh(); show();
}

/** Text from the decoder for the tuned signal, and whether that signal is on the air. */
export function received(text, nowActive) {
  const now = performance.now(), { mode, hz } = settings.get();
  if (active && !nowActive) idleSince = now;
  const flipped = active !== nowActive; active = nowActive;
  if (live && now - lastText > MODES[mode].quiet * 1000) finish();
  text = text.replace(/\r\n?/g, '\n');
  if (!live) text = text.trimStart();
  if (!text) { if (flipped) show(); return; }
  lastText = now;
  live ??= { id: crypto.randomUUID(), t: Date.now(), text: '', call: null, me: false, guess: null, mode, hz, ...where() };
  live.text += text; sort(live, false); show();
  saveTimer ||= setTimeout(async () => { saveTimer = 0; if (live) { await store(live); refresh(); } }, 1500);
}
/** Saves something the operator sent. */
export async function sent(m) {
  const row = { id: crypto.randomUUID(), t: Date.now(), me: true, guess: null, ...where(), ...m };
  if (row.practice) return; await store(row); await refresh();
}
setInterval(() => {
  if (!live) return;
  const now = performance.now(), m = MODES[live.mode];
  if ((!active && now - idleSince > (m.slow ? 500 : 2000)) || now - lastText > m.quiet * 1000) finish();
}, 250);

/** The operator picked another signal. Returns how many seconds of past sound to replay, so nothing is saved twice. */
export function retune(to) {
  if (live && near(live, to) && Date.now() - live.t < 28000) {
    const m = live; live = null; clearTimeout(saveTimer); saveTimer = 0;
    if (!m.practice) ask('remove', m.id).then(refresh);
  } else finish();
  active = false; show();
  const e = ends.find(e => near(e, to));
  return e ? Math.min(30, (performance.now() - e.at) / 1000) : 30;
}
export const forget = () => { ends = []; };

export async function move(id, call) { await ask('move', id, call); open(call); }
export async function discard(id) { await ask('remove', id); refresh(); }
export async function removeChat(call) { if (live?.call === call) { live = null; show(); } await ask('removeChat', call); open(HEARD); }
export async function clearUnsorted() { if (live && !live.call) { live = null; show(); } chat.set({ practice: [] }); await ask('removeUnsorted'); refresh(); }

window.addEventListener('focus', () => { const { view } = chat.get(); if (view !== HEARD) ask('seen', view).then(refresh); });
window.addEventListener('beforeunload', () => { if (live) store(live); });
