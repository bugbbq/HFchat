// Turns the stream of decoded text into saved messages, and holds what the chat screens show.
import { alike, forMe, piece, repeats, spans, whose } from './calls.js';
import { clean, cut, noise, trimEnd } from './copy.js';
import { MODES } from './modes.js';
import { ask, createStore, settings } from './store.js';

export const HEARD = '*', ALL = '#';                          // listening in on the tuned signal, and everything heard
export const chat = createStore({ view: HEARD, chats: [], thread: [], heard: [], contacts: [], practice: [], live: null, copy: null, active: false, words: '', hits: null, problem: '' });
let where = () => ({ freq: null, band: null, practice: false });
export const setWhere = fn => { where = fn; };

const near = (a, b) => a.mode === b.mode && Math.abs(a.hz - b.hz) < 40;
let live = null, active = false, idleSince = 0, lastText = 0, ends = [], lastCall = null, working = null, saveTimer = 0, loading = 0;
const show = () => chat.set({ live: live && { ...live }, active });
// Whoever was last heard, or written to, on this same frequency; and whether the operator is in a contact with them.
const RECENT = 600000;
function company(m) {
  const at = m.at ?? performance.now(), here = l => l && near(l, m) && l.freq === m.freq && !!l.practice === !!m.practice && at - l.at < RECENT ? l.call : null;
  const talk = here(working), partner = here(lastCall) ?? talk;
  return { partner, talking: !!partner && partner === talk };
}
const sort = (m, final) => {
  // Noise belongs to nobody. It stays out of the chats, but History keeps it.
  m.noise = noise(m); if (m.noise) return Object.assign(m, { call: null, me: false, guess: null });
  const w = whose(m.text, { mine: settings.get().call || null, known: chat.get().chats.map(c => c.call), final, ...company(m) }); m.call = w.call; m.me = w.me; m.guess = w.guess;
};
/** The station the operator is in a contact with on this signal, if there is one. */
export const partnerAt = at => { const c = company({ ...where(), ...at }); return c.talking ? c.partner : null; };
/** Is this callsign that station's, perhaps misread? */
export const isPartner = (call, partner) => !call || call === partner || alike(call, partner);
/** The operator moved the open chat to another mode or spot: go on with the same station there. */
export function follow(to) { const w = working; if (w && chat.get().view === w.call && performance.now() - w.at < RECENT) { carry(w.call, to); if (lastCall !== w) lastCall = { ...w }; } }

function store(m) {
  if (m.practice) return Promise.resolve();
  const c = company(m); m.aside = !!m.call && !m.me && !forMe(m.text, settings.get().call || null, c.talking && c.partner === m.call);
  m.unread = !!m.call && !m.me && !m.aside && !(chat.get().view === m.call && document.hasFocus());
  const { id, t, call, me, text, guess, unread, aside, freq, band, mode, hz, snr } = m, doubt = m.doubt?.includes('?') ? m.doubt : null;
  return ask('save', { id, t, call, me, text, doubt, guess, unread, aside, freq, band, mode, hz, snr }).catch(e => chat.set({ problem: `This message couldn't be saved (${e.message}).` }));
}
export async function refresh() {
  const turn = ++loading, { view, words } = chat.get();
  const [chats, heard, contacts, thread, hits] = await Promise.all([ask('chats'), ask('heard'), ask('contacts'), view === HEARD || view === ALL ? [] : ask('thread', view).then(r => r.messages), words.trim() ? ask('find', words.trim()) : null]);
  if (turn === loading) chat.set({ chats, heard, contacts, thread, hits });
}
export function open(view) {
  chat.set({ view, thread: [] });
  if (view !== HEARD && view !== ALL) ask('seen', view).then(refresh); else refresh();
}
/** Puts a station on the chat list. Only the operator does this. */
export async function keep(call) { await ask('keep', call); await refresh(); }
/** Changes a chat's emoji, or whether it is a favourite. */
export async function mark(call, change) { await ask('mark', call, change); await refresh(); }
const kept = call => chat.get().chats.some(c => c.call === call);
/** The messages on one signal in the last hour, whoever sent them. */
export const spot = (all, at) => all.filter(m => near(m, at) && (m.practice || m.freq === at.freq) && !!m.practice === !!at.practice && m.t > Date.now() - 3600000);
export const search = words => { chat.set({ words }); refresh(); };

export async function finish() {
  clearTimeout(saveTimer); saveTimer = 0;
  const m = live; live = null;
  if (!m) return;
  const fresh = e => performance.now() - e.at < 180000;
  ends = ends.filter(e => !near(e, m) && fresh(e));
  const before = lastCall && near(lastCall, m) && lastCall.freq === m.freq && fresh(lastCall) ? lastCall.call : null;
  ends.push({ mode: m.mode, hz: m.hz, at: lastText });
  const parts = spans(m.text).map(([at, end], i) => ({ ...m, id: i ? crypto.randomUUID() : m.id, t: m.t + i, ...trimEnd(cut(m, at, end)) })), practice = [];
  for (const p of parts) {
    sort(p, true);
    if (!p.call && !p.me && p.text.replace(/\s/g, '').length < 3) { if (!p.practice) await ask('remove', p.id); continue; }   // a click, not a message
    if (!p.call && !p.me) p.guess ??= before;
    if (p.call && !p.me) {
      const spot = { mode: p.mode, hz: p.hz, freq: p.freq, practice: p.practice, call: p.call, at: performance.now() }, was = company(p).partner;
      if (piece(was, p.call) && !p.practice) await mend(was, p.call);
      if (working?.call === was && was !== p.call && piece(was, p.call)) working = { ...working, call: p.call };
      lastCall = spot; if (working && working.call === p.call) working = spot;
    }
    if (p.practice) practice.push(p); else await store(p);
  }
  chat.set({ practice: [...chat.get().practice, ...practice] });
  await refresh(); show();
}

// A station first read with part of its callsign missing has now given all of it: bring its last half hour along.
async function mend(short, call) {
  const recent = (await ask('thread', short)).messages.filter(m => m.t > Date.now() - 1800000);
  if (!recent.length || recent.some(m => !m.me && repeats(m.text, short))) return;
  for (const m of recent) await store({ ...m, call, me: !!m.me, guess: null });
  if (kept(short)) { await ask('keep', call); if (!(await ask('thread', short)).messages.length) await ask('drop', short); }
  if (chat.get().view === short) chat.set({ view: call, thread: [] });
}

/** Text from the decoder for the tuned signal, whether that signal is on the air, and which letters are doubtful. */
export function received(text, nowActive, marks, heard) {
  const now = performance.now(), { mode, hz } = settings.get();
  if (active && !nowActive) idleSince = now;
  const flipped = active !== nowActive; active = nowActive;
  if (live && now - lastText > MODES[mode].quiet * 1000) finish();
  let doubt; [text, doubt] = clean(text, marks);
  if (!live) { const skip = text.length - text.trimStart().length; text = text.slice(skip); doubt = doubt.slice(skip); }
  if (!text) { if (flipped) show(); return; }
  lastText = now;
  live ??= { id: crypto.randomUUID(), t: Date.now(), text: '', doubt: '', snr: null, sum: 0, n: 0, call: null, me: false, guess: null, mode, hz, ...where() };
  live.text += text; live.doubt += doubt; if (heard?.n) { live.sum += heard.sum; live.n += heard.n; live.snr = Math.round(10 * Math.log10(live.sum / live.n)); } sort(live, false); show();
  if (!live.noise) chat.set({ copy: { text: live.text, doubt: live.doubt } });                    // for the report; stays until the operator tunes elsewhere
  saveTimer ||= setTimeout(async () => { saveTimer = 0; if (live) { await store(live); refresh(); } }, 1500);
}
/** Saves something the operator sent. */
export async function sent(m) {
  const row = { id: crypto.randomUUID(), t: Date.now(), me: true, guess: null, ...where(), ...m };
  if (row.practice) return;
  if (row.call) working = lastCall = { mode: row.mode, hz: row.hz, freq: row.freq, practice: false, call: row.call, at: performance.now() };
  await store(row); await refresh();
}
setInterval(() => {
  if (!live) return;
  const now = performance.now(), m = MODES[live.mode];
  if ((!active && now - Math.max(idleSince, lastText) > (live.noise ? .5 : m.gap ?? 2) * 1000) || now - lastText > m.quiet * 1000) finish();
}, 250);

/** The operator picked another signal. Returns how many seconds of past sound to replay, so nothing is saved twice. */
export function retune(to) {
  if (live && near(live, to) && Date.now() - live.t < 28000) {
    const m = live; live = null; clearTimeout(saveTimer); saveTimer = 0;
    if (!m.practice) ask('remove', m.id).then(refresh);
  } else finish();
  active = false; chat.set({ copy: null }); show();
  const e = ends.find(e => near(e, to));
  return e ? Math.min(30, (performance.now() - e.at) / 1000) : 30;
}
export const forget = () => { ends = []; };
/** The operator and the station they are talking with go on in another mode, on the same frequency. */
export function carry(call, to) { for (const l of [lastCall, working]) if (l?.call === call) Object.assign(l, to, { at: performance.now() }); }

export async function move(id, call) { await ask('move', id, call); open(call); }
/** Puts everything in one chat into another. */
export async function moveChat(from, to) {
  for (const l of [lastCall, working]) if (l?.call === from) l.call = to;
  if (live?.call === from) live.call = to;
  await ask('moveChat', from, to); if (chat.get().view === from) open(to); else refresh();
}
export async function discard(id) { await ask('remove', id); refresh(); }
export async function removeChat(call) { if (live?.call === call) { live = null; show(); } await ask('removeChat', call); if (chat.get().view === call) open(HEARD); else refresh(); }
export async function clearUnsorted() { if (live && !kept(live.call)) { live = null; show(); } chat.set({ practice: [] }); await ask('removeUnsorted'); refresh(); }

/** Deletes messages older than the operator chose, if they did. */
export async function tidy() {
  const { tidy: days } = settings.get(); if (!days) return;
  if (await ask('expire', days)) { const { view, chats } = chat.get(); await refresh(); if (chats.some(c => c.call === view) && !kept(view)) open(HEARD); }
}
setTimeout(() => { tidy().catch(() => {}); setInterval(() => tidy().catch(() => {}), 1800000); }, 3000);

window.addEventListener('focus', () => { const { view } = chat.get(); if (view !== HEARD && view !== ALL) ask('seen', view).then(refresh); });
window.addEventListener('beforeunload', () => { if (live) store(live); });
