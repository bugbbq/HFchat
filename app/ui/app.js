import { createChats } from './chats.js';
import { baseCall } from './calls.js';

const $ = id => document.getElementById(id);
const RATE = 48000, SPAN = 3000;                      // sound card rate, width of the waterfall in Hz
// name shown: [engine name, bandwidth in Hz, seconds of quiet that end a message]
const MODES = {
  'PSK31': ['PSK31', 31, 10], 'PSK63': ['PSK63', 63, 10],
  'Olivia 8/250': ['Olivia-8/250', 250, 25], 'Olivia 8/500': ['Olivia-8/500', 500, 25], 'Olivia 16/500': ['Olivia-16/500', 500, 25],
  'Contestia 8/250': ['Contestia-8/250', 250, 25], 'Contestia 8/500': ['Contestia-8/500', 500, 25],
};
const PRACTICE = { 'practice:psk31': ['PSK31', 'psk31.wav'], 'practice:olivia': ['Olivia 8/250', 'olivia-8-250.wav'], 'practice:contestia': ['Contestia 8/250', 'contestia-8-250.wav'] };

const saved = (() => { try { return JSON.parse(localStorage.getItem('settings')) ?? {}; } catch { return {}; } })();
const S = { mode: 'PSK31', hz: 1500, host: '127.0.0.1', port: '4532', source: '', label: '', call: '', look: 'dark', ...saved };
if (!MODES[S.mode]) S.mode = 'PSK31';
const save = () => localStorage.setItem('settings', JSON.stringify(S));

// ---- Decoder
const decoder = new Worker('decoder.js', { type: 'module' });
let session = 0, zeroSince = 0, loudUntil = 0, listening = '';
const tune = () => {
  save();
  const mode = MODES[S.mode][0], back = chats.retune({ mode: S.mode, hz: S.hz });
  decoder.postMessage({ open: { id: ++session, mode, hz: S.hz, back } });
};
let ready; const decoderReady = new Promise(done => { ready = done; });
decoder.onerror = () => sound("The decoder couldn't start. Please close Ragchew and open it again.", true);
decoder.onmessage = ({ data }) => {
  if (data.ready) ready();
  if (data.problem) sound(data.problem, true);
  if ('text' in data && data.id === session) chats.received(data.text, data.active);
  if ('level' in data && listening) {
    const now = performance.now();
    $('level').value = Math.max(0, Math.min(1, 1 + Math.log10(data.level + 1e-6) / 3.5));
    if (data.peak > 1e-5) zeroSince = now;
    if (data.peak > 0.98) loudUntil = now + 3000;
    if (now - zeroSince > 3000) sound('No sound coming in. Is this the right input?', true);
    else if (now < loudUntil) sound("The sound is too strong. Turn down the radio's USB output level.", true);
    else sound(listening);
  }
};
const sound = (text, warn = false) => { if ($('sound').textContent !== text) $('sound').textContent = text; $('sound').className = warn ? 'warn' : ''; };

// ---- Sound in. sinkId "none" means Ragchew never opens a sound output, so nothing can reach the radio.
let ctx = null, node = null, stream = null, analyser = null, tap = null, starting = 0;
async function graph() {
  if (ctx) return;
  const c = new AudioContext({ sampleRate: RATE, sinkId: { type: 'none' } });
  await c.audioWorklet.addModule('tap.js');
  if (ctx) return c.close();
  ctx = c;
  tap = new AudioWorkletNode(ctx, 'tap', { channelCount: 1, channelCountMode: 'explicit' });
  const { port1, port2 } = new MessageChannel();
  tap.port.postMessage(port1, [port1]); decoder.postMessage({ port: port2 }, [port2]);
  tap.connect(ctx.destination);
  analyser = new AnalyserNode(ctx, { fftSize: 16384, smoothingTimeConstant: 0 });
}
function halt() {
  if (node) { node.onended = null; node.disconnect(); node.stop?.(); }
  stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
  node = stream = null; listening = ''; $('level').value = 0;
}
async function start() {
  const turn = ++starting, id = $('source').value;
  halt(); chats.finish(); chats.forget(); zeroSince = performance.now(); loudUntil = 0;
  decoder.postMessage({ forget: true });
  if (!id) return sound('Not listening. Choose your radio\'s sound input above, or try a practice recording.');
  sound('Starting…');
  try {
    await graph();
    if (PRACTICE[id]) {
      const [mode, file] = PRACTICE[id];
      const wav = await ctx.decodeAudioData(await (await fetch('practice/' + file)).arrayBuffer());
      if (turn !== starting) return;
      $('mode').value = S.mode = mode; S.hz = 1500; tune(); mark();
      node = new AudioBufferSourceNode(ctx, { buffer: wav });
      node.onended = () => { listening = ''; $('level').value = 0; sound('The practice recording has finished. Choose it again to replay it.'); $('source').value = ''; chats.finish(); };
      listening = 'Playing a practice recording. No radio needed.';
    } else {
      const got = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (turn !== starting) return got.getTracks().forEach(t => t.stop());
      stream = got;
      stream.getTracks()[0].onended = () => { halt(); sound('The sound input was disconnected. Ragchew will carry on when it returns.', true); };
      node = new MediaStreamAudioSourceNode(ctx, { mediaStream: stream });
      listening = 'Listening';
    }
    node.connect(tap); node.connect(analyser); node.start?.();
    await ctx.resume();
    sound(listening); chats.refresh();
  } catch (e) {
    if (turn !== starting) return;
    halt();
    sound(e.name === 'NotAllowedError' ? 'Your computer blocked the sound input. On Windows, open Settings > Privacy & security > Microphone, and allow desktop apps.'
      : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? "That sound input isn't connected."
      : e.name === 'NotReadableError' ? "Another app has taken over that sound input, or it isn't working. Close other radio apps and choose it again."
      : `The sound input couldn't start (${e.message}).`, true);
  }
}
async function inputs() {
  // Windows lists its default input twice more under other names; those would follow the wrong device.
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && !['default', 'communications', ''].includes(d.deviceId));
  const codecs = all.filter(d => /usb audio\s*codec/i.test(d.label));
  const mine = all.find(d => d.deviceId === S.source) ?? all.find(d => S.label && d.label === S.label) ?? (!S.source && codecs.length === 1 ? codecs[0] : null);
  const keep = PRACTICE[$('source').value] ? $('source').value : mine?.deviceId ?? '';
  const group = (label, items) => { const g = document.createElement('optgroup'); g.label = label; g.append(...items.map(([v, t]) => new Option(t, v))); return g; };
  $('source').replaceChildren(new Option('Choose a sound input', ''),
    group('Sound inputs', all.map((d, i) => [d.deviceId, d.label || `Input ${i + 1}`])),
    group('Practice recordings', Object.entries(PRACTICE).map(([k, [m]]) => [k, `Practice: ${m}`])));
  $('source').value = keep;
  if (mine && mine.deviceId === keep && S.source !== mine.deviceId) { S.source = mine.deviceId; S.label = mine.label; save(); }
}
$('source').onchange = () => {
  const o = $('source').selectedOptions[0];
  if (!PRACTICE[o.value]) { S.source = o.value; S.label = o.value ? o.textContent : ''; save(); }
  start();
};
navigator.mediaDevices.ondevicechange = async () => { const live = stream?.active; await inputs(); if (!live && !PRACTICE[$('source').value] && $('source').value) start(); };

// ---- Waterfall
const cv = $('cv'), g = cv.getContext('2d', { alpha: false }), W = cv.width, line = g.createImageData(W, 1);
const STOPS = [[0, 5, 8, 13], [.3, 20, 48, 92], [.55, 34, 150, 205], [.78, 255, 180, 50], [1, 255, 250, 235]];
const COLORS = Array.from({ length: 256 }, (_, i) => { const x = i / 255, k = Math.max(1, STOPS.findIndex(s => s[0] >= x)), a = STOPS[k - 1], b = STOPS[k], t = (x - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(c => a[c] + (b[c] - a[c]) * t); });
const HZ = RATE / 16384; let db = null, floor = null; const power = new Float32Array(1200);
g.fillStyle = '#05080d'; g.fillRect(0, 0, W, cv.height);
setInterval(() => {
  if (!node || !analyser) return;
  db ??= new Float32Array(analyser.frequencyBinCount);
  analyser.getFloatFrequencyData(db);
  if (!Number.isFinite(db[200])) return;
  const mid = Float32Array.from(db.subarray(100, 950)).sort()[425];
  floor = floor === null || Math.abs(mid - floor) > 15 ? mid : floor + (mid - floor) * .05;
  for (let i = 0; i < 1200; i++) power[i] += (10 ** (db[i] / 10) - power[i]) * .15;
  for (let x = 0; x < W; x++) { const c = COLORS[Math.max(0, Math.min(255, (db[x] - floor + 4) * 6.5)) | 0]; line.data.set(c, x * 4); line.data[x * 4 + 3] = 255; }
  g.drawImage(cv, 0, 0, W, cv.height - 1, 0, 1, W, cv.height - 1); g.putImageData(line, 0, 0);
}, 125);
for (let f = 500; f < SPAN; f += 500) { const s = document.createElement('span'); s.textContent = f; s.style.left = f / SPAN * 100 + '%'; $('scale').append(s); }
// PSK is narrow, so a click settles on the middle of the nearest signal.
function snap(hz) {
  if (!S.mode.startsWith('PSK')) return hz;
  const w = MODES[S.mode][1];
  for (let n = 0; n < 4; n++) {
    const a = Math.max(1, Math.round((hz - w) / HZ)), b = Math.min(1198, Math.round((hz + w) / HZ)), base = Math.min(...power.subarray(a, b + 1)) * 4;
    let sum = 0, at = 0;
    for (let i = a; i <= b; i++) { const p = Math.max(0, power[i] - base); sum += p; at += p * i * HZ; }
    if (!sum) return hz;
    hz = at / sum;
  }
  return hz;
}
const mark = () => { const w = MODES[S.mode][1]; $('cur').style.left = (S.hz - w / 2) / SPAN * 100 + '%'; $('cur').style.width = w / SPAN * 100 + '%'; $('fall').setAttribute('aria-valuenow', Math.round(S.hz)); };
const go = hz => { S.hz = Math.round(Math.max(100, Math.min(2900, hz))); mark(); tune(); chats.refresh(); };
$('fall').onclick = e => { const r = $('fall').getBoundingClientRect(); go(snap((e.clientX - r.left) / r.width * SPAN)); };
$('fall').onkeydown = e => { const d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -50, PageUp: 50 }[e.key]; if (d) { e.preventDefault(); go(S.hz + d); } };
$('mode').append(...Object.keys(MODES).map(m => new Option(m)));
$('mode').onchange = () => { S.mode = $('mode').value; mark(); tune(); chats.refresh(); };

// ---- Radio
let rig = { status: 'offline', message: 'Connecting to the radio', freq: null };
radio.onChange(s => {
  if (s.freq !== rig.freq && rig.freq !== null) { decoder.postMessage({ forget: true }); chats.finish(); chats.forget(); }
  rig = s;
  const on = s.status === 'connected';
  $('freq').textContent = on ? `${(s.freq / 1e6).toFixed(6)} MHz` : 'No radio connection';
  $('freq').classList.toggle('off', !on);
  $('band').hidden = !s.band; $('band').textContent = s.band ?? ''; $('band').dataset.b = s.band ?? '';
  $('rigtext').textContent = !on ? s.message : [s.band ? '' : 'Outside the ham bands', s.mode, /LSB/.test(s.mode) ? 'Most digital signals need USB or DATA-U' : ''].filter(Boolean).join(' · ');
});

// ---- Settings
function dress() {
  document.documentElement.dataset.theme = S.look;
  $('mycall').textContent = S.call || 'Set your callsign'; $('mycall').classList.toggle('unset', !S.call);
}
const settings = first => { for (const k of ['call', 'look', 'host', 'port']) $(k).value = S[k]; $('call').setCustomValidity(''); $('dlg').returnValue = ''; $('dlg').showModal(); $(first).focus(); };
$('settings').onclick = () => settings('call'); $('mycall').onclick = () => settings('call');
$('cancel').onclick = () => $('dlg').close();
$('call').oninput = () => $('call').setCustomValidity($('call').value.trim() && !baseCall($('call').value) ? "That doesn't look like a callsign" : '');
$('dlg').onclose = () => {
  if ($('dlg').returnValue !== 'ok') return;
  const moved = S.host !== $('host').value.trim() || S.port !== $('port').value.trim();
  S.call = baseCall($('call').value) ?? ''; S.look = $('look').value; S.host = $('host').value.trim(); S.port = $('port').value.trim();
  save(); dress(); chats.refresh();
  if (moved) radio.connect(S.host, S.port);
};
const tick = () => { const d = new Date(); $('utc').textContent = d.toISOString().slice(11, 19); $('local').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
setInterval(tick, 1000); tick();

const chats = createChats(() => ({
  freq: PRACTICE[$('source').value] ? null : rig.freq, band: PRACTICE[$('source').value] ? null : rig.band, practice: !!PRACTICE[$('source').value],
  mode: S.mode, hz: S.hz, quiet: MODES[S.mode][2], slow: !S.mode.startsWith('PSK'), mine: S.call || null, listening: !!listening,
  tuned: `Decoding ${S.mode} at ${Math.round(S.hz)} Hz. Click a signal above to change it.`,
}), text => sound(text, true));

$('mode').value = S.mode; mark(); dress(); chats.refresh(); radio.connect(S.host, S.port);
await Promise.all([decoderReady, inputs()]);
tune(); start();
