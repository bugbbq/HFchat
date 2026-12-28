// Turns a message into sound, off the main thread.
import load from './engine/engine-tx.mjs';
const engine = await load({ locateFile: f => new URL('./engine/' + f, import.meta.url).href });
onmessage = ({ data: { id, mode, hz, text, only } }) => {
  const n = engine.ccall('tx_make', 'number', ['string', 'number', 'string'], [mode, hz, text]);
  const sound = n && !only ? engine.HEAPF32.slice(engine._tx_sound() >> 2, (engine._tx_sound() >> 2) + n) : null;
  postMessage({ id, seconds: n / 48000, sound }, sound ? [sound.buffer] : []);
};
postMessage({ ready: true });
