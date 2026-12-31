// Turns a message into sound, off the main thread, and changes it while it is being sent.
import load from './engine/engine-tx.mjs';
const engine = await load({ locateFile: f => new URL('./engine/' + f, import.meta.url).href });
const sound = n => engine.HEAPF32.slice(engine._tx_sound() >> 2, (engine._tx_sound() >> 2) + n);
const starts = changed => { const p = engine._tx_starts(changed) >> 2; return engine.HEAP32.slice(p, p + engine._tx_letters(changed)); };   // the sample at which each letter begins
onmessage = ({ data: { id, mode, hz, text, only, rsid, change, keep } }) => {
  if (keep) return engine._tx_keep();
  if (change !== undefined) {
    const n = engine.ccall('tx_change', 'number', ['string', 'number'], [text, change]), rest = n ? sound(n - change) : null;
    return postMessage({ id, seconds: n / 48000, sound: rest, starts: n ? starts(1) : null }, rest ? [rest.buffer] : []);
  }
  engine._tx_rsid(rsid ? 1 : 0);
  const n = engine.ccall('tx_make', 'number', ['string', 'number', 'string'], [mode, hz, text]), all = n && !only ? sound(n) : null;
  postMessage({ id, seconds: n / 48000, sound: all, starts: all ? starts(0) : null }, all ? [all.buffer] : []);
};
postMessage({ ready: true });
