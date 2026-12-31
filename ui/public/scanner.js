// Watches the whole passband: finds each signal, works out its mode and reads it, for the labels on the waterfall.
import load from './engine/engine.mjs';

const engine = await load({ locateFile: f => new URL('./engine/' + f, import.meta.url).href }), buffer = engine._rx_buffer();
let run = 0, deaf = false;
function hear(x) {
  if (deaf) return;
  engine.HEAPF64.set(x, buffer >> 3);
  const text = engine.UTF8ToString(engine._scan_feed(x.length));
  if (text) postMessage({ run, signals: text.split('\n').filter(Boolean).map(l => { const [id, mode, hz, on, told, fresh] = l.split('\t'); return { id: Number(id), mode, hz: Number(hz), on: on === '1', told: told === '1', fresh }; }) });
}
onmessage = ({ data }) => {
  if (data.port) data.port.onmessage = e => hear(e.data);
  if ('deaf' in data) deaf = data.deaf;
  if ('rsid' in data) engine._scan_rsid(data.rsid ? 1 : 0);
  if (data.restart) { run = data.restart; engine._scan_start(); }
  if (data.identify) { const [mode, hz] = engine.UTF8ToString(engine._scan_identify(data.identify)).split('\t'); postMessage({ run, ask: data.ask, mode, hz: Number(hz) }); }
};
engine._scan_start();
postMessage({ ready: true });
