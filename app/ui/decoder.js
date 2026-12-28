// Runs the modem engine off the main thread. Keeps the last half minute of sound, so that picking a
// signal also shows what it was saying just before.
import load from './engine/engine.mjs';

const RATE = 8000, KEEP = 30 * RATE;
const engine = await load({ locateFile: f => new URL('./engine/' + f, import.meta.url).href });
const buffer = engine._rx_buffer();
const past = new Float32Array(KEEP);
let end = 0, filled = 0, current = null, square = 0, peak = 0, count = 0;

const feed = x => { engine.HEAPF64.set(x, buffer >> 3); return engine.UTF8ToString(engine._rx_feed(x.length)); };
function open(o) {
  if (!engine.ccall('rx_open', 'number', ['string', 'number'], [o.mode, o.hz])) return postMessage({ problem: `The engine can't decode ${o.mode}` });
  current = o;
  let text = '';
  for (let i = filled; i > 0;) {
    const from = (end - i + KEEP) % KEEP, n = Math.min(1024, i, KEEP - from);
    text += feed(past.subarray(from, from + n)); i -= n;
  }
  if (text) postMessage({ id: o.id, text });
}
function hear(x) {
  const first = Math.min(x.length, KEEP - end);
  past.set(x.subarray(0, first), end); past.set(x.subarray(first), 0);
  end = (end + x.length) % KEEP; filled = Math.min(KEEP, filled + x.length);
  for (const v of x) { square += v * v; peak = Math.max(peak, Math.abs(v)); }
  if ((count += x.length) >= RATE / 4) { postMessage({ level: Math.sqrt(square / count), peak }); square = peak = count = 0; }
  if (!current) return;
  const text = feed(x);
  if (text) postMessage({ id: current.id, text });
}
onmessage = ({ data }) => {
  if (data.port) data.port.onmessage = e => hear(e.data);
  if (data.forget) filled = 0;
  if (data.open) open(data.open);
};
postMessage({ ready: true });
