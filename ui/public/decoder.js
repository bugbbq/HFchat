// Runs the modem engine off the main thread. Keeps the last half minute of sound, so that picking a
// signal also shows what it was saying just before.
import load from './engine/engine.mjs';

const RATE = 8000, KEEP = 30 * RATE;
const engine = await load({ locateFile: f => new URL('./engine/' + f, import.meta.url).href });
const buffer = engine._rx_buffer();
const past = new Float32Array(KEEP);
let db = null, deaf = false, end = 0, filled = 0, current = null, was = false, square = 0, peak = 0, count = 0;

const feed = x => { engine.HEAPF64.set(x, buffer >> 3); const text = engine.UTF8ToString(engine._rx_feed(x.length)); let marks = text && engine.UTF8ToString(engine._rx_doubts()); if (marks.length !== text.length) marks = '.'.repeat(text.length); return { text, marks }; };
let squelch = .4, sum = 0, n = 0;
// The signal's strength since the last report, as a ratio, so that it averages rightly.
const listen = () => { const db = engine._rx_active() ? engine._rx_snr() : -99; if (db > -40) { sum += 10 ** (db / 10); n++; } return db > -40 ? db : null; };
const strength = () => { const s = { sum, n }; sum = n = 0; return s; };
function open(o) {
  if (!engine.ccall('rx_open', 'number', ['string', 'number'], [o.mode, o.hz])) return postMessage({ problem: `The engine can't decode ${o.mode}` });
  current = o; was = false; engine._rx_squelch(squelch); sum = n = 0;
  let text = '', marks = '', on = false;
  for (let i = Math.min(filled, Math.round((o.back ?? 30) * RATE)); i > 0;) {
    const from = (end - i + KEEP) % KEEP, size = Math.min(1024, i, KEEP - from);
    const got = feed(past.subarray(from, from + size)), now = !!engine._rx_active();
    if (now && !on && text.trim()) { text += '\n'; marks += '.'; }                        // keep separate turns apart; the last letters of one come after it has ended
    text += got.text; marks += got.marks; i -= size; listen(); on = now;
  }
  postMessage({ id: o.id, text, marks, heard: strength(), active: !!engine._rx_active() });
}
function hear(x) {
  if (deaf) return;
  const first = Math.min(x.length, KEEP - end);
  past.set(x.subarray(0, first), end); past.set(x.subarray(first), 0);
  end = (end + x.length) % KEEP; filled = Math.min(KEEP, filled + x.length);
  for (const v of x) { square += v * v; peak = Math.max(peak, Math.abs(v)); }
  if ((count += x.length) >= RATE / 4) { postMessage({ level: Math.sqrt(square / count), peak, steady: current ? engine._rx_steady() : 0, snr: current ? db : null, tuned: current && engine._rx_active() ? { id: current.id, hz: engine._rx_tuned() } : null }); square = peak = count = 0; }
  if (!current) return;
  const { text, marks } = feed(x); db = listen();
  const active = !!engine._rx_active();
  if (text || active !== was) postMessage({ id: current.id, text, marks, heard: strength(), active });
  was = active;
}
onmessage = ({ data }) => {
  if (data.port) data.port.onmessage = e => hear(e.data);
  if ('deaf' in data) deaf = data.deaf;                                  // while sending, so HFchat doesn't read itself
  if ('squelch' in data) { squelch = data.squelch; engine._rx_squelch(squelch); }
  if (data.forget) filled = 0;
  if (data.open) open(data.open);
};
postMessage({ ready: true });
