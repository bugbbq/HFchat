// Run with: node --test rig/     Tests marked "real rigctld" are skipped if Hamlib is not installed.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { test } from 'node:test';
import { explain } from './hamlib.js';
import { Rig, bandOf } from './rig.js';
const FILE = process.env.HFCHAT_RIGCTLD || 'rigctld';

const FAST = { pollMs: 20, retryMs: 40, timeoutMs: 300 };
const until = async (rig, want) => {
  const signal = AbortSignal.timeout(5000);
  while (!want(rig.state)) await once(rig, 'change', { signal });
  return rig.state;
};
// A stand-in rigctld. `reply` maps a received line to an answer, or undefined to stay silent.
async function fake(t, reply, port = 0) {
  const heard = [], socks = new Set();
  const server = net.createServer(s => {
    socks.add(s); s.on('error', () => {});
    s.on('data', d => { for (const line of String(d).trim().split('\n')) { heard.push(line); const r = reply(line, s); if (r) s.write(r); } });
  });
  server.listen(port, '127.0.0.1'); await once(server, 'listening');
  const close = () => { socks.forEach(s => s.destroy()); server.close(); };
  t.after(close);
  return { port: server.address().port, heard, close };
}
const begin = (t, opts) => { const rig = new Rig({ ...FAST, ...opts }); t.after(() => rig.stop()); rig.start(); return rig; };
const normal = l => l.includes('chk_vfo') ? 'ChkVFO: 0\n' : l.startsWith('+f') ? 'get_freq:\nFrequency: 14071000\nRPRT 0\n' : 'get_mode:\nMode: PKTUSB\nPassband: 3000\nRPRT 0\n';

test('reads frequency, band and mode, and only ever sends the three questions', async t => {
  const s = await fake(t, normal), rig = begin(t, { port: s.port });
  assert.deepEqual(await until(rig, x => x.status === 'connected'), { status: 'connected', message: 'Connected', freq: 14071000, band: '20m', mode: 'PKTUSB', passband: 3000 });
  await new Promise(r => setTimeout(r, 150));
  assert.ok(s.heard.length > 6);
  assert.deepEqual([...new Set(s.heard)].sort(), ['+\\chk_vfo', '+f', '+m']);
});

test('copes with replies in pieces and with other chk_vfo wording', async t => {
  for (const chk of ['0\n', 'chk_vfo:\nChkVFO: 0\nRPRT 0\n', 'RPRT -11\n']) {
    const s = await fake(t, (l, sock) => { const r = l.includes('chk_vfo') ? chk : normal(l); [...r].forEach((c, i) => setTimeout(() => sock.write(c), i / 5)); });
    const rig = begin(t, { port: s.port });
    assert.equal((await until(rig, x => x.status === 'connected')).freq, 14071000);
    rig.stop();
  }
});

test('radio off: says so, hides the old reading, then recovers', async t => {
  let off = false;
  const s = await fake(t, l => off && !l.includes('chk') ? 'get_freq:\nRPRT -5\n' : normal(l)), rig = begin(t, { port: s.port });
  await until(rig, x => x.status === 'connected');
  off = true;
  const st = await until(rig, x => x.status === 'no-radio');
  assert.equal(st.freq, null); assert.match(st.message, /isn't answering/);
  off = false;
  await until(rig, x => x.status === 'connected');
});

test('rigctld missing, then started, then stopped, then started again', async t => {
  const probe = await fake(t, normal), port = probe.port; probe.close();
  const rig = begin(t, { port });
  assert.match((await until(rig, x => x.status === 'offline')).message, /isn't running/);
  const one = await fake(t, normal, port);
  await until(rig, x => x.status === 'connected');
  one.close();
  assert.equal((await until(rig, x => x.status === 'offline')).freq, null);
  await fake(t, normal, port);
  await until(rig, x => x.status === 'connected');
});

test('a server that goes silent counts as lost', async t => {
  let mute = false;
  const s = await fake(t, l => mute ? undefined : normal(l)), rig = begin(t, { port: s.port });
  await until(rig, x => x.status === 'connected');
  mute = true;
  assert.match((await until(rig, x => x.status === 'offline')).message, /stopped answering/);
  mute = false;
  await until(rig, x => x.status === 'connected');
});

test('stop() stays stopped', async t => {
  const s = await fake(t, normal), rig = begin(t, { port: s.port });
  await until(rig, x => x.status === 'connected');
  rig.stop();
  const n = s.heard.length;
  await new Promise(r => setTimeout(r, 150));
  assert.equal(rig.state.status, 'offline'); assert.ok(s.heard.length <= n + 1);
});

test('bands and bad ports', () => {
  assert.equal(bandOf(7035000), '40m'); assert.equal(bandOf(14350000), '20m'); assert.equal(bandOf(9000000), null);
  assert.throws(() => new Rig({ port: 'abc' }), /valid port/);
});

const hamlib = spawnSync(FILE, ['--version']).status === 0;
for (const extra of [[], ['--vfo']]) {
  test(`real rigctld ${extra.join('')} shared with another app`, { skip: !hamlib && 'Hamlib is not installed' }, async t => {
    const free = await fake(t, normal), port = free.port; free.close();
    const d = spawn(FILE, ['-m', '1', '-T', '127.0.0.1', '-t', String(port), ...extra], { stdio: 'ignore' });  // model 1: simulated radio
    t.after(() => d.kill('SIGKILL'));
    const rig = begin(t, { port });
    assert.equal((await until(rig, x => x.status === 'connected')).freq, 145000000);
    // The "other app" moves the simulated radio; ours should notice.
    const other = net.connect(port, '127.0.0.1'), v = extra.length ? 'currVFO ' : '';
    t.after(() => other.destroy());
    other.write(`F ${v}7070000\nM ${v}USB 2400\n`);
    const st = await until(rig, x => x.freq === 7070000 && x.mode === 'USB');
    assert.equal(st.band, '40m');
  });
}

test('tuning: sets frequency then mode, only when asked', async t => {
  let hz = 14071000, mode = 'USB', keyed = 0;
  const s = await fake(t, l => l === '+t' ? `get_ptt:\nPTT: ${keyed}\nRPRT 0\n` : l.startsWith('+F') ? (hz = Number(l.split(' ').at(-1)), 'set_freq: x\nRPRT 0\n') : l.startsWith('+M') ? (mode = l.split(' ')[1], 'set_mode: x\nRPRT 0\n')
    : l === '+f' ? `get_freq:\nFrequency: ${hz}\nRPRT 0\n` : l === '+m' ? `get_mode:\nMode: ${mode}\nPassband: 3000\nRPRT 0\n` : normal(l));
  const rig = begin(t, { port: s.port });
  await assert.rejects(rig.tune(7070000, 'PKTUSB'), /isn't connected/);
  await until(rig, x => x.status === 'connected');
  await rig.tune(7070000, 'PKTUSB'); await until(rig, x => x.freq === 7070000 && x.mode === 'PKTUSB');
  assert.deepEqual(s.heard.filter(l => /^\+[tFM]/.test(l)), ['+t', '+F 7070000', '+M PKTUSB -1']);
  await assert.rejects(rig.tune(11000000, 'PKTUSB'), /outside the ham bands/); await assert.rejects(rig.tune(7070000, 'X\nT 1'), /Unknown radio mode/);
  keyed = 1; await assert.rejects(rig.tune(14070000, 'PKTUSB'), /transmitting/); assert.equal(hz, 7070000);
});
test('real rigctld: tuning', { skip: spawnSync(FILE, ['--version']).error && 'Hamlib not installed' }, async t => {
  for (const extra of [[], ['--vfo']]) {
    const port = 45320 + extra.length, p = spawn(FILE, ['-m', '1', '-T', '127.0.0.1', '-t', port, ...extra]); t.after(() => p.kill('SIGKILL'));
    const rig = begin(t, { port, timeoutMs: 3000 }); await until(rig, x => x.status === 'connected');
    await rig.tune(14090000, 'PKTUSB'); const st = await until(rig, x => x.freq === 14090000); assert.equal(st.mode, 'PKTUSB'); assert.equal(st.band, '20m');
  }
});

test('explains what Hamlib says about a serial port on Windows', () => {
  const at = { link: 'serial', device: 'COM5' };
  assert.match(explain('serial_open: serial port COM5 is already open\r\nrig.c(1284):rig_open returning2(-6) IO error\r\n', at), /Another program is using COM5/);
  assert.match(explain('serial_open: serial port COM5 does not exist\r\n', at), /COM5 couldn't be opened/);
});

test('reads the meters only while asked to, and never again one that failed', async t => {
  const s = await fake(t, l => (l === '+l SWR' ? 'get_level: SWR\n1.350000\nRPRT 0\n' : l === '+l ALC' ? 'get_level: ALC\nRPRT -11\n' : normal(l))), rig = begin(t, { port: s.port, pollMs: 60, meterMs: 10 }), got = [];
  rig.on('meters', m => got.push(m)); await until(rig, x => x.status === 'connected'); await new Promise(r => setTimeout(r, 100));
  assert.ok(!s.heard.some(l => l.startsWith('+l')));
  rig.meters(true); await new Promise(r => setTimeout(r, 250)); rig.meters(false); await new Promise(r => setTimeout(r, 50));
  assert.ok(got.length > 5); assert.deepEqual(got[0], { swr: 1.35, alc: null }); assert.equal(s.heard.filter(l => l === '+l ALC').length, 1);
  const asked = s.heard.length, n = got.length; await new Promise(r => setTimeout(r, 200));
  assert.equal(got.length, n); assert.ok(!s.heard.slice(asked).some(l => l.startsWith('+l'))); assert.ok(s.heard.length > asked);
});

test('reads the meters of a real rigctld', { skip: spawnSync(FILE, ['--version']).error && 'rigctld is not installed' }, async t => {
  for (const extra of [[], ['--vfo']]) {
    const port = 4700 + Math.floor(Math.random() * 200), p = spawn(FILE, ['-m', '1', '-t', String(port), ...extra]); t.after(() => p.kill());
    const rig = begin(t, { port, pollMs: 100, timeoutMs: 2000 }); await until(rig, x => x.status === 'connected'); rig.meters(true);
    const [m] = await once(rig, 'meters', { signal: AbortSignal.timeout(3000) }); assert.ok(m.swr >= 1 && m.alc >= 0 && m.alc <= 1, JSON.stringify(m)); rig.stop();
  }
});
